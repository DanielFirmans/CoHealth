import * as SecureStore from 'expo-secure-store';

const CREDENTIALS_KEY = 'cohealth_strava_credentials';
const SESSION_KEY = 'cohealth_strava_session';

export interface StravaCredentials {
  clientId: string;
  clientSecret: string;
}

export interface StravaSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  athleteId: number;
  athleteName: string | null;
  scope: string;
  connectedAt: number;
}

const envClientId = () => (process.env.EXPO_PUBLIC_STRAVA_CLIENT_ID ?? '').trim();
const envClientSecret = () => (process.env.EXPO_PUBLIC_STRAVA_CLIENT_SECRET ?? '').trim();

export async function getStravaCredentials(): Promise<StravaCredentials> {
  const raw = await SecureStore.getItemAsync(CREDENTIALS_KEY).catch(() => null);
  let storedId = '';
  let storedSecret = '';
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<StravaCredentials>;
      storedId = typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
      storedSecret = typeof parsed.clientSecret === 'string' ? parsed.clientSecret.trim() : '';
    } catch {
      // Ignore corrupt entry.
    }
  }
  return {
    clientId: storedId || envClientId(),
    clientSecret: storedSecret || envClientSecret(),
  };
}

export async function setStravaCredentials(credentials: StravaCredentials): Promise<void> {
  const clean: StravaCredentials = {
    clientId: credentials.clientId.trim(),
    clientSecret: credentials.clientSecret.trim(),
  };
  if (!clean.clientId && !clean.clientSecret) {
    await SecureStore.deleteItemAsync(CREDENTIALS_KEY).catch(() => {});
    return;
  }
  await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(clean));
}

export async function getStravaSession(): Promise<StravaSession | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StravaSession>;
    if (
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken ||
      typeof parsed.refreshToken !== 'string' ||
      !parsed.refreshToken ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.athleteId !== 'number' ||
      typeof parsed.connectedAt !== 'number'
    ) {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: parsed.expiresAt,
      athleteId: parsed.athleteId,
      athleteName: typeof parsed.athleteName === 'string' ? parsed.athleteName : null,
      scope: typeof parsed.scope === 'string' ? parsed.scope : '',
      connectedAt: parsed.connectedAt,
    };
  } catch {
    return null;
  }
}

export async function setStravaSession(session: StravaSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearStravaSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
}
