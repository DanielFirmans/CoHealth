import { describe, expect, it } from 'bun:test';

import {
  buildStravaAuthorizeUrl,
  exchangeStravaCode,
  parseStravaCallbackUrl,
  refreshStravaToken,
  StravaGrantExpiredError,
} from './directOAuth';

describe('direct Strava OAuth helpers', () => {
  it('builds mobile authorize URL with or without gear read scope', () => {
    const basic = new URL(buildStravaAuthorizeUrl({ clientId: '12345', state: 'abc' }));
    expect(basic.origin + basic.pathname).toBe('https://www.strava.com/oauth/mobile/authorize');
    expect(basic.searchParams.get('client_id')).toBe('12345');
    expect(basic.searchParams.get('redirect_uri')).toBe('joyofit://settings/strava');
    expect(basic.searchParams.get('scope')).toBe('activity:write,read');
    expect(basic.searchParams.get('state')).toBe('abc');

    const withGear = new URL(buildStravaAuthorizeUrl({ clientId: '12345', state: 'xyz', gear: true }));
    expect(withGear.searchParams.get('scope')).toBe('activity:write,read,profile:read_all');
  });

  it('validates callback state and extracts code or error reason', () => {
    expect(parseStravaCallbackUrl('joyofit://settings/strava?code=c1&scope=read,activity:write&state=s1', 's1')).toEqual({
      ok: true,
      code: 'c1',
      scope: 'read,activity:write',
    });
    expect(parseStravaCallbackUrl('joyofit://settings/strava?code=c1&state=wrong', 's1')).toEqual({
      ok: false,
      reason: 'invalid_state',
    });
    expect(parseStravaCallbackUrl('joyofit://settings/strava?error=access_denied&state=s1', 's1')).toEqual({
      ok: false,
      reason: 'access_denied',
    });
  });

  it('exchanges authorization code and refreshes tokens cleanly', async () => {
    const fetchMock = (async () =>
      new Response(
        JSON.stringify({
          access_token: 'acc-1',
          refresh_token: 'ref-1',
          expires_at: 2_000_000_000,
          athlete: { id: 77, firstname: 'Budi', lastname: 'Santoso' },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const exchanged = await exchangeStravaCode({ clientId: '10', clientSecret: 'sec', code: 'c1', fetchImpl: fetchMock });
    expect(exchanged).toEqual({
      accessToken: 'acc-1',
      refreshToken: 'ref-1',
      expiresAt: 2_000_000_000,
      athleteId: 77,
      athleteName: 'Budi Santoso',
      scope: '',
    });

    const badFetch = (async () => new Response(JSON.stringify({ message: 'Bad Request' }), { status: 400 })) as unknown as typeof fetch;
    await expect(refreshStravaToken({ clientId: '10', clientSecret: 'sec', refreshToken: 'ref-1', fetchImpl: badFetch })).rejects.toThrow(
      StravaGrantExpiredError,
    );
  });
});
