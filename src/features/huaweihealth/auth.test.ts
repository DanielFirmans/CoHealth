import { describe, expect, test } from 'bun:test';

import {
  buildHuaweiAuthorizeUrl,
  decodeJwtDisplayName,
  exchangeHuaweiCode,
  HUAWEI_AUTHORIZE_URL,
  HUAWEI_DEFAULT_SCOPES,
  HuaweiGrantExpiredError,
  parseHuaweiCallbackUrl,
  refreshHuaweiToken,
  revokeHuaweiToken,
} from './auth';

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: unknown) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return `${encode({ alg: 'RS256' })}.${encode(payload)}.sig`;
}

describe('huaweihealth/auth', () => {
  test('buildHuaweiAuthorizeUrl includes PKCE, state, and offline access', () => {
    const url = buildHuaweiAuthorizeUrl({
      clientId: ' 101234567 ',
      redirectUri: 'joyofit://settings/huawei-health',
      state: 'st-1',
      codeChallenge: 'ch-abc',
    });
    const parsed = new URL(url);
    expect(`${parsed.origin}${parsed.pathname}`).toBe(HUAWEI_AUTHORIZE_URL);
    expect(parsed.searchParams.get('response_type')).toBe('code');
    expect(parsed.searchParams.get('access_type')).toBe('offline');
    expect(parsed.searchParams.get('client_id')).toBe('101234567');
    expect(parsed.searchParams.get('redirect_uri')).toBe('joyofit://settings/huawei-health');
    expect(parsed.searchParams.get('state')).toBe('st-1');
    expect(parsed.searchParams.get('code_challenge')).toBe('ch-abc');
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');
    expect(parsed.searchParams.get('scope')).toBe(HUAWEI_DEFAULT_SCOPES.join(' '));
  });

  test('parseHuaweiCallbackUrl validates state and extracts code or failure reason', () => {
    expect(parseHuaweiCallbackUrl('joyofit://settings/huawei-health?code=abc123&state=ok', 'ok')).toEqual({ ok: true, code: 'abc123' });
    expect(parseHuaweiCallbackUrl('joyofit://settings/huawei-health?error=access_denied&state=ok', 'ok')).toEqual({
      ok: false,
      reason: 'access_denied',
    });
    expect(parseHuaweiCallbackUrl('joyofit://settings/huawei-health?code=abc123&state=wrong', 'ok')).toEqual({
      ok: false,
      reason: 'invalid_state',
    });
    expect(parseHuaweiCallbackUrl('not-a-url', 'ok')).toEqual({ ok: false, reason: 'other' });
  });

  test('decodeJwtDisplayName reads name or email from OIDC id_token', () => {
    expect(decodeJwtDisplayName(makeJwt({ name: 'Budi Santoso', email: 'budi@example.com' }))).toBe('Budi Santoso');
    expect(decodeJwtDisplayName(makeJwt({ email: 'budi@example.com' }))).toBe('budi@example.com');
    expect(decodeJwtDisplayName('malformed')).toBeNull();
  });

  test('exchangeHuaweiCode posts authorization_code and parses token + displayName', async () => {
    let seenBody = '';
    const fetchMock = (async (_url: string | URL | Request, init?: RequestInit) => {
      seenBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          access_token: 'at-1',
          refresh_token: 'rt-1',
          expires_in: 3600,
          scope: 'openid profile',
          id_token: makeJwt({ display_name: 'Sari' }),
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const result = await exchangeHuaweiCode({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: 'joyofit://settings/huawei-health',
      code: 'auth-code',
      codeVerifier: 'verifier-1',
      fetchImpl: fetchMock,
      nowSec: () => 1000,
    });
    expect(seenBody).toContain('grant_type=authorization_code');
    expect(seenBody).toContain('code=auth-code');
    expect(seenBody).toContain('code_verifier=verifier-1');
    expect(result).toEqual({
      accessToken: 'at-1',
      refreshToken: 'rt-1',
      expiresAt: 4600,
      scope: 'openid profile',
      displayName: 'Sari',
    });
  });

  test('refreshHuaweiToken throws HuaweiGrantExpiredError on 400 invalid_grant', async () => {
    const fetchMock = (async () =>
      new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Token expired' }), { status: 400 })) as typeof fetch;

    await expect(
      refreshHuaweiToken({ clientId: 'cid', clientSecret: 'csec', refreshToken: 'rt-bad', fetchImpl: fetchMock }),
    ).rejects.toThrow(HuaweiGrantExpiredError);
  });

  test('revokeHuaweiToken sends token parameter cleanly', async () => {
    let seenBody = '';
    const fetchMock = (async (_url: string | URL | Request, init?: RequestInit) => {
      seenBody = String(init?.body ?? '');
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    await revokeHuaweiToken('rt-1', fetchMock);
    expect(seenBody).toBe('token=rt-1');
  });
});
