import { t } from '@/i18n';

export const STRAVA_AUTHORIZE_URL = 'https://www.strava.com/oauth/mobile/authorize';
export const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';
export const STRAVA_DEAUTHORIZE_URL = 'https://www.strava.com/oauth/deauthorize';
export const STRAVA_REDIRECT_URI = 'joyofit://settings/strava';

const OAUTH_TIMEOUT_MS = 30_000;

export class StravaGrantExpiredError extends Error {}

export interface StravaTokenResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  athleteId: number | null;
  athleteName: string | null;
  scope: string;
}

export function buildStravaAuthorizeUrl({
  clientId,
  redirectUri = STRAVA_REDIRECT_URI,
  state,
  gear = false,
}: {
  clientId: string;
  redirectUri?: string;
  state: string;
  gear?: boolean;
}): string {
  const scope = gear ? 'activity:write,read,profile:read_all' : 'activity:write,read';
  const params = new URLSearchParams({
    client_id: clientId.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope,
    state,
  });
  return `${STRAVA_AUTHORIZE_URL}?${params.toString()}`;
}

export type StravaCallbackResult =
  | { ok: true; code: string; scope: string }
  | { ok: false; reason: 'access_denied' | 'invalid_state' | 'other' };

export function parseStravaCallbackUrl(url: string, expectedState: string): StravaCallbackResult {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: 'other' };
  }
  const error = parsed.searchParams.get('error');
  if (error) {
    return { ok: false, reason: error === 'access_denied' ? 'access_denied' : 'other' };
  }
  const returnedState = parsed.searchParams.get('state');
  if (expectedState && returnedState !== expectedState) {
    return { ok: false, reason: 'invalid_state' };
  }
  const code = parsed.searchParams.get('code')?.trim();
  if (!code) return { ok: false, reason: 'other' };
  return { ok: true, code, scope: parsed.searchParams.get('scope') ?? '' };
}

function formatAthleteName(athlete: unknown): string | null {
  if (!athlete || typeof athlete !== 'object') return null;
  const record = athlete as { firstname?: unknown; lastname?: unknown; username?: unknown };
  const first = typeof record.firstname === 'string' ? record.firstname.trim() : '';
  const last = typeof record.lastname === 'string' ? record.lastname.trim() : '';
  const full = [first, last].filter(Boolean).join(' ').trim();
  if (full) return full;
  return typeof record.username === 'string' && record.username.trim() ? record.username.trim() : null;
}

async function postStravaToken(
  params: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<StravaTokenResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OAUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(STRAVA_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(params).toString(),
      signal: controller.signal,
    });
    const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      if (response.status === 400 || response.status === 401) {
        const msg = typeof json?.message === 'string' ? json.message : `Strava OAuth ${response.status}`;
        throw new StravaGrantExpiredError(msg);
      }
      throw new Error(t('common:strava.answered', { status: response.status }));
    }
    const accessToken = typeof json?.access_token === 'string' ? json.access_token : '';
    const refreshToken = typeof json?.refresh_token === 'string' ? json.refresh_token : '';
    const expiresAt = typeof json?.expires_at === 'number' && Number.isFinite(json.expires_at) ? Math.floor(json.expires_at) : 0;
    if (!accessToken || !refreshToken || expiresAt <= 0) {
      throw new Error('Strava returned an incomplete token response');
    }
    const athlete = json?.athlete as { id?: unknown } | undefined;
    const athleteId = typeof athlete?.id === 'number' && Number.isFinite(athlete.id) ? athlete.id : null;
    return {
      accessToken,
      refreshToken,
      expiresAt,
      athleteId,
      athleteName: formatAthleteName(athlete),
      scope: '',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function exchangeStravaCode(args: {
  clientId: string;
  clientSecret: string;
  code: string;
  fetchImpl?: typeof fetch;
}): Promise<StravaTokenResult> {
  return postStravaToken(
    {
      client_id: args.clientId.trim(),
      client_secret: args.clientSecret.trim(),
      code: args.code.trim(),
      grant_type: 'authorization_code',
    },
    args.fetchImpl,
  );
}

export function refreshStravaToken(args: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl?: typeof fetch;
}): Promise<StravaTokenResult> {
  return postStravaToken(
    {
      client_id: args.clientId.trim(),
      client_secret: args.clientSecret.trim(),
      refresh_token: args.refreshToken.trim(),
      grant_type: 'refresh_token',
    },
    args.fetchImpl,
  );
}

export async function deauthorizeStrava(accessToken: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!accessToken) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OAUTH_TIMEOUT_MS);
  try {
    await fetchImpl(STRAVA_DEAUTHORIZE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: accessToken }).toString(),
      signal: controller.signal,
    }).catch(() => undefined);
  } finally {
    clearTimeout(timer);
  }
}
