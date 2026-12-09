import * as Crypto from 'expo-crypto';
import { useSQLiteContext } from 'expo-sqlite';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  autoUploadNewWorkouts,
  disconnectStrava,
  syncStravaStatus,
} from '@/cloud/strava';
import { isIos } from '@/components/IosUnavailable';
import {
  getStravaSettings,
  setStravaAddDevice,
  setStravaAddLink,
  setStravaAutoUpload,
  type StravaSettings,
} from '@/db/strava';
import {
  getStravaWebConnectedAt,
  setManualRoute,
  setStravaWebConnectedAt,
} from '@/features/strava/manualStore';
import { clearStravaWebSession } from '../../modules/strava-upload-web';
import {
  buildStravaAuthorizeUrl,
  exchangeStravaCode,
  parseStravaCallbackUrl,
  STRAVA_REDIRECT_URI,
} from '@/features/strava/directOAuth';
import {
  getStravaCredentials,
  getStravaSession,
  setStravaCredentials,
  setStravaSession,
} from '@/features/strava/tokenVault';
import { errorMessage } from '@/format';
import { t } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';

/** Same debounce as the cloud upload: a burst of sync events becomes one pass. */
const AUTO_UPLOAD_DEBOUNCE_MS = 3_000;

export interface StravaSlots {
  full: boolean;
  releasedAt: number | null;
}

const OPEN: StravaSlots = { full: false, releasedAt: null };

export interface StravaContextValue {
  configured: boolean;
  signedIn: boolean;
  settings: StravaSettings;
  serverReady: boolean | null;
  busy: boolean;
  error: string | null;
  slots: StravaSlots;
  clientId: string;
  clientSecret: string;
  athleteName: string | null;
  webConnectedAt: number | null;
  connect: (options?: { gear?: boolean; clientId?: string; clientSecret?: string }) => Promise<void>;
  disconnect: () => Promise<void>;
  markWebConnected: () => Promise<void>;
  disconnectWeb: () => Promise<void>;
  saveCredentials: (clientId: string, clientSecret: string) => Promise<void>;
  setAutoUpload: (on: boolean) => Promise<void>;
  setAddLink: (on: boolean) => Promise<void>;
  setAddDevice: (on: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

const EMPTY: StravaSettings = {
  connectedAt: null,
  athleteId: null,
  addLink: false,
  addDevice: true,
  gearScope: false,
  manualUpload: true,
  autoUpload: true,
};

const StravaContext = createContext<StravaContextValue | null>(null);

export function useStrava(): StravaContextValue {
  const value = useContext(StravaContext);
  if (!value) throw new Error('useStrava must be used inside StravaProvider');
  return value;
}

const FAILURES: Record<string, 'accessDenied' | 'scopeMissing' | 'invalidState'> = {
  access_denied: 'accessDenied',
  scope_missing: 'scopeMissing',
  invalid_state: 'invalidState',
};

/**
 * Direct on-device Strava connection (no JoyoRogo backend): stores the user's Strava API app credentials and OAuth tokens
 * in SecureStore, syncs local status, and automatically uploads newly finished workouts when Auto-sync is on.
 */
export function StravaProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { dataVersion } = useWatch();

  const [settings, setSettings] = useState<StravaSettings>(EMPTY);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [athleteName, setAthleteName] = useState<string | null>(null);
  const [webConnectedAt, setWebConnectedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foreground, setForeground] = useState(0);

  const reload = useCallback(async () => {
    const [stored, creds, session, webAt] = await Promise.all([
      getStravaSettings(db),
      getStravaCredentials(),
      getStravaSession(),
      getStravaWebConnectedAt(db),
    ]);
    setSettings(stored);
    setClientId(creds.clientId);
    setClientSecret(creds.clientSecret);
    setAthleteName(session?.athleteName ?? null);
    setWebConnectedAt(webAt);
  }, [db]);

  const refresh = useCallback(async () => {
    await syncStravaStatus(db);
    await reload();
  }, [db, reload]);

  useEffect(() => {
    let live = true;
    (async () => {
      await syncStravaStatus(db);
      const [stored, creds, session, webAt] = await Promise.all([
        getStravaSettings(db),
        getStravaCredentials(),
        getStravaSession(),
        getStravaWebConnectedAt(db),
      ]);
      if (!live) return;
      setSettings(stored);
      setClientId(creds.clientId);
      setClientSecret(creds.clientSecret);
      setAthleteName(session?.athleteName ?? null);
      setWebConnectedAt(webAt);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [db]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setForeground((n) => n + 1);
      void refresh().catch(() => {});
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (settings.connectedAt === null || !settings.autoUpload) return;
    const timer = setTimeout(() => {
      if (isIos && AppState.currentState !== 'active') return;
      void autoUploadNewWorkouts(db)
        .then(() => reload())
        .catch(() => {});
    }, AUTO_UPLOAD_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [db, settings.connectedAt, settings.autoUpload, dataVersion, foreground, reload]);

  const saveCredentials = useCallback(
    async (id: string, secret: string) => {
      await setStravaCredentials({ clientId: id, clientSecret: secret });
      await reload();
    },
    [reload],
  );

  const connect = useCallback(
    async (options: { gear?: boolean; clientId?: string; clientSecret?: string } = {}) => {
      setError(null);
      setBusy(true);
      try {
        const stored = await getStravaCredentials();
        const id = (options.clientId ?? stored.clientId).trim();
        const secret = (options.clientSecret ?? stored.clientSecret).trim();
        if (!id || !secret) {
          setError(t('settings:strava.credentialsMissing'));
          return;
        }
        await setStravaCredentials({ clientId: id, clientSecret: secret });
        const state = Crypto.randomUUID();
        const url = buildStravaAuthorizeUrl({
          clientId: id,
          redirectUri: STRAVA_REDIRECT_URI,
          state,
          gear: options.gear === true,
        });
        const result = await WebBrowser.openAuthSessionAsync(url, STRAVA_REDIRECT_URI);
        if (result.type !== 'success') {
          return;
        }
        const parsed = parseStravaCallbackUrl(result.url, state);
        if (!parsed.ok) {
          setError(t(`common:strava.${FAILURES[parsed.reason] ?? 'failed'}`));
          return;
        }
        const tokenResult = await exchangeStravaCode({
          clientId: id,
          clientSecret: secret,
          code: parsed.code,
        });
        if (!tokenResult.athleteId) {
          throw new Error(t('common:strava.failed'));
        }
        const now = Math.floor(Date.now() / 1000);
        await setStravaSession({
          accessToken: tokenResult.accessToken,
          refreshToken: tokenResult.refreshToken,
          expiresAt: tokenResult.expiresAt,
          athleteId: tokenResult.athleteId,
          athleteName: tokenResult.athleteName,
          scope: parsed.scope || (options.gear ? 'activity:write,read,profile:read_all' : 'activity:write,read'),
          connectedAt: now,
        });
        await refresh();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const disconnect = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await disconnectStrava(db);
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [db, reload]);

  const markWebConnected = useCallback(async () => {
    setError(null);
    const now = Math.floor(Date.now() / 1000);
    await setStravaWebConnectedAt(db, now);
    await setManualRoute(db, 'inApp').catch(() => {});
    await reload();
  }, [db, reload]);

  const disconnectWeb = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await clearStravaWebSession().catch(() => {});
      await setStravaWebConnectedAt(db, null);
      if (settings.connectedAt !== null) {
        await disconnectStrava(db);
      }
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [db, reload, settings.connectedAt]);

  const setAutoUpload = useCallback(
    async (on: boolean) => {
      await setStravaAutoUpload(db, on);
      await reload();
    },
    [db, reload],
  );

  const setAddLink = useCallback(
    async (on: boolean) => {
      await setStravaAddLink(db, on);
      await reload();
    },
    [db, reload],
  );

  const setAddDevice = useCallback(
    async (on: boolean) => {
      await setStravaAddDevice(db, on);
      await reload();
    },
    [db, reload],
  );

  const value = useMemo<StravaContextValue>(
    () => ({
      configured: true,
      signedIn: true,
      settings,
      serverReady: true,
      busy,
      error,
      slots: OPEN,
      clientId,
      clientSecret,
      athleteName,
      webConnectedAt,
      connect,
      disconnect,
      markWebConnected,
      disconnectWeb,
      saveCredentials,
      setAutoUpload,
      setAddLink,
      setAddDevice,
      refresh,
    }),
    [
      settings,
      busy,
      error,
      clientId,
      clientSecret,
      athleteName,
      webConnectedAt,
      connect,
      disconnect,
      markWebConnected,
      disconnectWeb,
      saveCredentials,
      setAutoUpload,
      setAddLink,
      setAddDevice,
      refresh,
    ],
  );

  return <StravaContext.Provider value={value}>{children}</StravaContext.Provider>;
}
