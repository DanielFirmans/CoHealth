export const DEFAULT_HUAWEI_REDIRECT_URI = 'joyofit://settings/huawei-health';

export const HUAWEI_AUTHORIZE_URL = 'https://oauth-login.cloud.huawei.com/oauth2/v3/authorize';
export const HUAWEI_TOKEN_URL = 'https://oauth-login.cloud.huawei.com/oauth2/v3/token';
export const HUAWEI_REVOKE_URL = 'https://oauth-login.cloud.huawei.com/oauth2/v3/revoke';

export const HUAWEI_DEFAULT_SCOPES = [
  'openid',
  'profile',
  'https://www.huawei.com/healthkit/activityrecord.read',
  'https://www.huawei.com/healthkit/activityrecord.write',
  'https://www.huawei.com/healthkit/activity.read',
  'https://www.huawei.com/healthkit/activity.write',
  'https://www.huawei.com/healthkit/location.read',
  'https://www.huawei.com/healthkit/location.write',
  'https://www.huawei.com/healthkit/step.read',
  'https://www.huawei.com/healthkit/step.write',
  'https://www.huawei.com/healthkit/historydata.open.year',
] as const;

const OAUTH_TIMEOUT_MS = 30_000;

export class HuaweiGrantExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HuaweiGrantExpiredError';
  }
}

export interface HuaweiTokenResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scope: string;
  displayName: string | null;
}

export function buildHuaweiAuthorizeUrl({
  clientId,
  redirectUri = DEFAULT_HUAWEI_REDIRECT_URI,
  state,
  codeChallenge,
  scope = HUAWEI_DEFAULT_SCOPES,
}: {
  clientId: string;
  redirectUri?: string;
  state: string;
  codeChallenge?: string;
  scope?: readonly string[];
}): string {
  const params = new URLSearchParams({
    response_type: 'code',
    access_type: 'offline',
    client_id: clientId.trim(),
    redirect_uri: redirectUri.trim() || DEFAULT_HUAWEI_REDIRECT_URI,
    scope: scope.join(' '),
    state,
  });
  if (codeChallenge) {
    params.set('code_challenge', codeChallenge);
    params.set('code_challenge_method', 'S256');
  }
  return `${HUAWEI_AUTHORIZE_URL}?${params.toString()}`;
}

export type HuaweiCallbackResult =
  | { ok: true; code: string }
  | { ok: false; reason: 'access_denied' | 'invalid_state' | 'other' };

export function parseHuaweiCallbackUrl(url: string, expectedState: string): HuaweiCallbackResult {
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
  return { ok: true, code };
}

/** Decodes the display name or email from an OIDC `id_token` payload without verifying signatures. */
export function decodeJwtDisplayName(idToken: string | null | undefined): string | null {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const jsonText =
      typeof atob === 'function'
        ? decodeURIComponent(
            atob(padded)
              .split('')
              .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
              .join(''),
          )
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(jsonText) as Record<string, unknown>;
    const candidate =
      (typeof payload.display_name === 'string' && payload.display_name) ||
      (typeof payload.name === 'string' && payload.name) ||
      (typeof payload.preferred_username === 'string' && payload.preferred_username) ||
      (typeof payload.email === 'string' && payload.email) ||
      '';
    const trimmed = candidate.trim();
    return trimmed || null;
  } catch {
    return null;
  }
}

async function postHuaweiToken(
  params: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
  nowSec = () => Math.floor(Date.now() / 1000),
): Promise<HuaweiTokenResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OAUTH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(HUAWEI_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(params).toString(),
      signal: controller.signal,
    });
    const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const desc =
        (typeof json?.error_description === 'string' && json.error_description) ||
        (typeof json?.error === 'string' && json.error) ||
        `HUAWEI OAuth ${response.status}`;
      if (response.status === 400 || response.status === 401) {
        throw new HuaweiGrantExpiredError(desc);
      }
      throw new Error(desc);
    }
    const accessToken = typeof json?.access_token === 'string' ? json.access_token : '';
    if (!accessToken) {
      throw new Error('HUAWEI OAuth did not return an access token');
    }
    const refreshToken = typeof json?.refresh_token === 'string' && json.refresh_token ? json.refresh_token : null;
    const expiresIn = typeof json?.expires_in === 'number' && Number.isFinite(json.expires_in) ? json.expires_in : 3600;
    const scope = typeof json?.scope === 'string' ? json.scope : '';
    const displayName = decodeJwtDisplayName(typeof json?.id_token === 'string' ? json.id_token : null);
    return {
      accessToken,
      refreshToken,
      expiresAt: nowSec() + Math.max(60, Math.floor(expiresIn)),
      scope,
      displayName,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function exchangeHuaweiCode({
  clientId,
  clientSecret,
  redirectUri = DEFAULT_HUAWEI_REDIRECT_URI,
  code,
  codeVerifier,
  fetchImpl = fetch,
  nowSec,
}: {
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  code: string;
  codeVerifier?: string;
  fetchImpl?: typeof fetch;
  nowSec?: () => number;
}): Promise<HuaweiTokenResult> {
  const params: Record<string, string> = {
    grant_type: 'authorization_code',
    client_id: clientId.trim(),
    client_secret: clientSecret.trim(),
    redirect_uri: redirectUri.trim() || DEFAULT_HUAWEI_REDIRECT_URI,
    code: code.trim(),
  };
  if (codeVerifier) params.code_verifier = codeVerifier;
  return postHuaweiToken(params, fetchImpl, nowSec);
}

export function refreshHuaweiToken({
  clientId,
  clientSecret,
  refreshToken,
  fetchImpl = fetch,
  nowSec,
}: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl?: typeof fetch;
  nowSec?: () => number;
}): Promise<HuaweiTokenResult> {
  return postHuaweiToken(
    {
      grant_type: 'refresh_token',
      client_id: clientId.trim(),
      client_secret: clientSecret.trim(),
      refresh_token: refreshToken,
    },
    fetchImpl,
    nowSec,
  );
}

export async function revokeHuaweiToken(token: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!token.trim()) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OAUTH_TIMEOUT_MS);
  try {
    await fetchImpl(HUAWEI_REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: controller.signal,
    }).catch(() => {});
  } finally {
    clearTimeout(timer);
  }
}
