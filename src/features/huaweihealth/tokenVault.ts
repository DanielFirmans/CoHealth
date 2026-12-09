import * as SecureStore from 'expo-secure-store';

import { DEFAULT_HUAWEI_REDIRECT_URI } from './auth';

export { DEFAULT_HUAWEI_REDIRECT_URI };

const CREDENTIALS_KEY = 'cohealth_huawei_credentials';
const SESSION_KEY = 'cohealth_huawei_session';

export interface HuaweiCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface HuaweiSession {
  mode: 'oauth' | 'manual';
  accessToken: string;
  refreshToken: string | null;
  /** Unix seconds when the access token expires (`0` when unknown for manual token mode). */
  expiresAt: number;
  clientId: string;
  scope: string;
  connectedAt: number;
  displayName: string | null;
}

const envClientId = () => (process.env.EXPO_PUBLIC_HUAWEI_CLIENT_ID ?? '').trim();
const envClientSecret = () => (process.env.EXPO_PUBLIC_HUAWEI_CLIENT_SECRET ?? '').trim();
const envRedirectUri = () => (process.env.EXPO_PUBLIC_HUAWEI_REDIRECT_URI ?? '').trim() || DEFAULT_HUAWEI_REDIRECT_URI;

export async function getHuaweiCredentials(): Promise<HuaweiCredentials> {
  const raw = await SecureStore.getItemAsync(CREDENTIALS_KEY).catch(() => null);
  let storedId = '';
  let storedSecret = '';
  let storedRedirect = '';
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<HuaweiCredentials>;
      storedId = typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
      storedSecret = typeof parsed.clientSecret === 'string' ? parsed.clientSecret.trim() : '';
      storedRedirect = typeof parsed.redirectUri === 'string' ? parsed.redirectUri.trim() : '';
    } catch {
      // Ignore corrupt entry.
    }
  }
  return {
    clientId: storedId || envClientId(),
    clientSecret: storedSecret || envClientSecret(),
    redirectUri: storedRedirect || envRedirectUri(),
  };
}

export async function setHuaweiCredentials(credentials: HuaweiCredentials): Promise<void> {
  const clean: HuaweiCredentials = {
    clientId: credentials.clientId.trim(),
    clientSecret: credentials.clientSecret.trim(),
    redirectUri: credentials.redirectUri.trim() || DEFAULT_HUAWEI_REDIRECT_URI,
  };
  if (!clean.clientId && !clean.clientSecret && clean.redirectUri === DEFAULT_HUAWEI_REDIRECT_URI) {
    await SecureStore.deleteItemAsync(CREDENTIALS_KEY).catch(() => {});
    return;
  }
  await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(clean));
}

export async function getHuaweiSession(): Promise<HuaweiSession | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<HuaweiSession>;
    if (
      (parsed.mode !== 'oauth' && parsed.mode !== 'manual') ||
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.connectedAt !== 'number'
    ) {
      return null;
    }
    return {
      mode: parsed.mode,
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' && parsed.refreshToken ? parsed.refreshToken : null,
      expiresAt: parsed.expiresAt,
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId : '',
      scope: typeof parsed.scope === 'string' ? parsed.scope : '',
      connectedAt: parsed.connectedAt,
      displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim() ? parsed.displayName.trim() : null,
    };
  } catch {
    return null;
  }
}

export async function setHuaweiSession(session: HuaweiSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearHuaweiSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
}
