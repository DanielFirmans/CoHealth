/**
 * Direct on-device HUAWEI ID OAuth 2.0 + Health Kit REST v2 pull & push orchestration.
 * Zero JoyoRogo server dependency: tokens stay in Expo SecureStore and sync runs directly from the phone.
 */
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { errorMessage } from '@/format';
import { pushLog } from '@/state/logStore';

import { HealthKitClient, type HealthKitToken } from './api';
import {
  buildHuaweiAuthorizeUrl,
  exchangeHuaweiCode,
  HUAWEI_DEFAULT_SCOPES,
  HuaweiGrantExpiredError,
  parseHuaweiCallbackUrl,
  refreshHuaweiToken,
  revokeHuaweiToken,
} from './auth';
import { pushPendingWorkoutsToHuawei, pushStepsToHuawei, pushWorkoutToHuawei } from './push';
import {
  clearHuaweiHealthState,
  getHuaweiHealthSettings,
  saveHuaweiSyncCounters,
  type HuaweiUploadRow,
} from './store';
import { syncHealthKit, type SyncResult, type SyncState } from './sync';
import {
  clearHuaweiSession,
  DEFAULT_HUAWEI_REDIRECT_URI,
  getHuaweiCredentials,
  getHuaweiSession,
  setHuaweiCredentials,
  setHuaweiSession,
  type HuaweiCredentials,
  type HuaweiSession,
} from './tokenVault';

const STATE_KEY = 'cohealth.huaweiHealth.sync';
/** Token refreshed when it expires within this many seconds. */
const TOKEN_MARGIN_S = 120;

export interface StoredSync extends SyncState {
  host?: string;
  lastSyncAt?: number;
  last?: Pick<SyncResult, 'workoutsAdded' | 'workoutsUpdated' | 'minutesWritten' | 'dayTotalsAdded' | 'missingScopes'> & {
    workoutsPushed?: number;
    stepsPushed?: number;
  };
}

export interface TwoWaySyncResult extends SyncResult {
  workoutsPushed: number;
  workoutsPushFailed: number;
  stepsPushed: number;
}

const EMPTY_STATE: StoredSync = { workoutsUntilMs: null, stepsUntilMs: null };

export function getStoredSync(): StoredSync {
  try {
    const raw = Storage.getItemSync(STATE_KEY);
    return raw ? { ...EMPTY_STATE, ...(JSON.parse(raw) as StoredSync) } : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

export function saveStoredSync(state: StoredSync): void {
  Storage.setItemSync(STATE_KEY, JSON.stringify(state));
}

export function clearStoredSync(): void {
  Storage.removeItemSync(STATE_KEY);
}

/** No valid HUAWEI ID grant is saved on this phone (not connected, disconnected, or refresh token expired). */
export class HuaweiHealthNotConnectedError extends Error {
  constructor(message = 'HUAWEI ID not connected') { // i18n-ok: developer fallback message
    super(message);
    this.name = 'HuaweiHealthNotConnectedError';
  }
}

export class HuaweiOAuthCancelledError extends Error {}

export class HuaweiOAuthFailedError extends Error {
  constructor(readonly reason: 'access_denied' | 'invalid_state' | 'other') {
    super(`HUAWEI ID OAuth failed: ${reason}`);
    this.name = 'HuaweiOAuthFailedError';
  }
}

const log = (message: string, direction: 'info' | 'error' = 'info') =>
  pushLog({ ts: Date.now(), direction, serviceId: null, commandId: null, hex: null, message: `huawei-health: ${message}` });

const appVersion = () => `${Platform.OS === 'ios' ? 'ios' : 'and'}_cohealth_${Constants.expoConfig?.version ?? '0'}`;

async function sha256Base64Url(input: string): Promise<string> {
  const b64 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** Runs browser OAuth 2.0 + PKCE directly against HUAWEI ID and saves the resulting session in SecureStore. */
export async function connectHuaweiOAuth(credsInput: HuaweiCredentials): Promise<HuaweiSession> {
  const clientId = credsInput.clientId.trim();
  const clientSecret = credsInput.clientSecret.trim();
  const redirectUri = credsInput.redirectUri.trim() || DEFAULT_HUAWEI_REDIRECT_URI;
  if (!clientId || !clientSecret) {
    throw new Error('Missing HUAWEI ID Client ID or Client Secret');
  }
  await setHuaweiCredentials({ clientId, clientSecret, redirectUri });

  const state = Crypto.randomUUID();
  const codeVerifier = `${Crypto.randomUUID()}${Crypto.randomUUID()}`.replace(/-/g, '');
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const url = buildHuaweiAuthorizeUrl({
    clientId,
    redirectUri,
    state,
    codeChallenge,
  });

  const authResult = await WebBrowser.openAuthSessionAsync(url, redirectUri);
  if (authResult.type !== 'success') {
    throw new HuaweiOAuthCancelledError();
  }

  const parsed = parseHuaweiCallbackUrl(authResult.url, state);
  if (!parsed.ok) {
    throw new HuaweiOAuthFailedError(parsed.reason);
  }

  const tokens = await exchangeHuaweiCode({
    clientId,
    clientSecret,
    redirectUri,
    code: parsed.code,
    codeVerifier,
  });

  const session: HuaweiSession = {
    mode: 'oauth',
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
    clientId,
    scope: tokens.scope || HUAWEI_DEFAULT_SCOPES.join(' '),
    connectedAt: Math.floor(Date.now() / 1000),
    displayName: tokens.displayName,
  };
  await setHuaweiSession(session);
  log('connected via HUAWEI ID OAuth 2.0');
  return session;
}

/** Connects using a manually pasted OAuth Access Token (useful while testing or without redirect setup). */
export async function connectHuaweiManualToken({
  accessToken,
  clientId,
  displayName,
}: {
  accessToken: string;
  clientId?: string;
  displayName?: string;
}): Promise<HuaweiSession> {
  const cleanToken = accessToken.trim();
  if (!cleanToken) throw new Error('Access token is empty');
  const session: HuaweiSession = {
    mode: 'manual',
    accessToken: cleanToken,
    refreshToken: null,
    expiresAt: 0,
    clientId: (clientId ?? '').trim(),
    scope: '',
    connectedAt: Math.floor(Date.now() / 1000),
    displayName: (displayName ?? '').trim() || null,
  };
  await setHuaweiSession(session);
  log('connected via manual Health Kit access token');
  return session;
}

let refreshPromise: Promise<HealthKitToken & { scope: string[]; connectedAt: number }> | null = null;

/** Returns a fresh Health Kit token + effective scope list, refreshing via OAuth refresh_token if close to expiry. */
export async function getFreshHuaweiToken(): Promise<HealthKitToken & { scope: string[]; connectedAt: number }> {
  if (refreshPromise) return refreshPromise;
  const run = doGetFreshHuaweiToken().finally(() => {
    refreshPromise = null;
  });
  refreshPromise = run;
  return run;
}

async function doGetFreshHuaweiToken(): Promise<HealthKitToken & { scope: string[]; connectedAt: number }> {
  const session = await getHuaweiSession();
  if (!session) throw new HuaweiHealthNotConnectedError();

  const effectiveScopes = (s: HuaweiSession): string[] => {
    const parsed = s.scope.split(/\s+/).filter(Boolean);
    return parsed.length > 0 ? parsed : [...HUAWEI_DEFAULT_SCOPES];
  };

  if (session.mode === 'manual') {
    return {
      accessToken: session.accessToken,
      clientId: session.clientId,
      scope: effectiveScopes(session),
      connectedAt: session.connectedAt,
    };
  }

  const now = Math.floor(Date.now() / 1000);
  if (session.expiresAt - now > TOKEN_MARGIN_S) {
    return {
      accessToken: session.accessToken,
      clientId: session.clientId,
      scope: effectiveScopes(session),
      connectedAt: session.connectedAt,
    };
  }

  if (!session.refreshToken) {
    await clearHuaweiSession();
    throw new HuaweiHealthNotConnectedError('Session expired and no refresh token is available');
  }

  const creds = await getHuaweiCredentials();
  const clientId = session.clientId || creds.clientId;
  const clientSecret = creds.clientSecret;
  if (!clientId || !clientSecret) {
    throw new HuaweiHealthNotConnectedError('Missing OAuth credentials to refresh HUAWEI ID token');
  }

  try {
    const refreshed = await refreshHuaweiToken({
      clientId,
      clientSecret,
      refreshToken: session.refreshToken,
    });
    const updated: HuaweiSession = {
      ...session,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? session.refreshToken,
      expiresAt: refreshed.expiresAt,
      scope: refreshed.scope || session.scope,
      displayName: refreshed.displayName ?? session.displayName,
    };
    await setHuaweiSession(updated);
    return {
      accessToken: updated.accessToken,
      clientId: updated.clientId,
      scope: effectiveScopes(updated),
      connectedAt: updated.connectedAt,
    };
  } catch (error) {
    if (error instanceof HuaweiGrantExpiredError) {
      await clearHuaweiSession();
      throw new HuaweiHealthNotConnectedError(error.message);
    }
    throw error;
  }
}

export function makeHuaweiClient(): HealthKitClient {
  const stored = getStoredSync();
  return new HealthKitClient({
    token: getFreshHuaweiToken,
    version: appVersion(),
    host: stored.host,
    onHost: (host) => saveStoredSync({ ...getStoredSync(), host }),
  });
}

/** Revokes tokens/consent best-effort at Huawei and clears local sync state + SecureStore session. */
export async function disconnectHuaweiHealth(db?: SQLiteDatabase): Promise<void> {
  const session = await getHuaweiSession();
  if (session) {
    try {
      const client = makeHuaweiClient();
      await client.revokeConsent().catch(() => {});
    } catch {
      // Ignore revoke failure during disconnect.
    }
    if (session.refreshToken) {
      await revokeHuaweiToken(session.refreshToken);
    } else {
      await revokeHuaweiToken(session.accessToken);
    }
  }
  await clearHuaweiSession();
  clearStoredSync();
  if (db) await clearHuaweiHealthState(db);
  log('disconnected HUAWEI ID');
}

/** Runs Pull from Huawei Health Kit + Push of local workouts/steps to Huawei Health Kit. */
export async function runTwoWayHuaweiSync(
  db: SQLiteDatabase,
  options: { isCancelled?: () => boolean; onProgress?: (fraction: number) => void; pushSteps?: boolean } = {},
): Promise<TwoWaySyncResult> {
  const stored = getStoredSync();
  const tokenInfo = await getFreshHuaweiToken();
  const client = makeHuaweiClient();
  const settings = await getHuaweiHealthSettings(db);
  const utcOffsetMinutes = -new Date().getTimezoneOffset();

  log(`two-way sync from workouts=${stored.workoutsUntilMs ?? 'start'} steps=${stored.stepsUntilMs ?? 'start'}`);
  try {
    const pullResult = await syncHealthKit({
      db,
      client,
      scope: tokenInfo.scope,
      connectedAt: tokenInfo.connectedAt,
      state: stored,
      saveState: (state) => saveStoredSync({ ...getStoredSync(), ...state }),
      utcOffsetMinutes,
      isCancelled: options.isCancelled,
      onProgress: (p) => options.onProgress?.(p * 0.7),
    });

    let workoutsPushed = 0;
    let workoutsPushFailed = 0;
    let stepsPushed = 0;

    if (!pullResult.cancelled && !options.isCancelled?.()) {
      const pushRes = await pushPendingWorkoutsToHuawei(db, client, tokenInfo.scope, utcOffsetMinutes);
      workoutsPushed = pushRes.pushed;
      workoutsPushFailed = pushRes.failed;
      options.onProgress?.(0.9);

      if ((options.pushSteps ?? settings.pushSteps) && !options.isCancelled?.()) {
        stepsPushed = await pushStepsToHuawei(db, client, tokenInfo.scope);
      }
      options.onProgress?.(1);

      const nowMs = Date.now();
      const { workoutsAdded, workoutsUpdated, minutesWritten, dayTotalsAdded, missingScopes } = pullResult;
      saveStoredSync({
        ...getStoredSync(),
        lastSyncAt: nowMs,
        last: {
          workoutsAdded,
          workoutsUpdated,
          minutesWritten,
          dayTotalsAdded,
          missingScopes,
          workoutsPushed,
          stepsPushed,
        },
      });
      await saveHuaweiSyncCounters(db, {
        lastSyncAt: Math.floor(nowMs / 1000),
        pulledWorkouts: workoutsAdded + workoutsUpdated,
        pushedWorkouts: workoutsPushed,
        pushedSteps: stepsPushed,
      });
    }

    log(
      `two-way sync done: pull +${pullResult.workoutsAdded}/~${pullResult.workoutsUpdated} workouts, push +${workoutsPushed} workouts / +${stepsPushed} step mins`,
    );
    return {
      ...pullResult,
      workoutsPushed,
      workoutsPushFailed,
      stepsPushed,
    };
  } catch (error) {
    log(`sync failed: ${errorMessage(error)}`, 'error');
    throw error;
  }
}

/** Pushes a single local workout immediately when user taps "Kirim ke Huawei Health Kit". */
export async function pushSingleWorkoutToHuawei(db: SQLiteDatabase, workoutId: number): Promise<HuaweiUploadRow> {
  const tokenInfo = await getFreshHuaweiToken();
  const client = makeHuaweiClient();
  const utcOffsetMinutes = -new Date().getTimezoneOffset();
  return pushWorkoutToHuawei(db, client, workoutId, tokenInfo.scope, utcOffsetMinutes);
}
