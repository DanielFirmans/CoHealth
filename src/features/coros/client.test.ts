import { describe, expect, it } from 'bun:test';

import {
  CorosApiError,
  CorosAuthError,
  CorosStsError,
  corosLogin,
  corosVerifyToken,
  fetchCorosSts,
  redactToken,
  uploadFitToCoros,
  type FetchLike,
} from './client';
import { COROS_STS_SALT, regionFromId, toCorosTimezone } from './constants';
import { bytesToBase64, md5Hex } from './md5';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('COROS constants & helpers', () => {
  it('maps COROS region ids 1, 2, 3 to en, cn, eu', () => {
    expect(regionFromId(1)).toBe('en');
    expect(regionFromId('2')).toBe('cn');
    expect(regionFromId(3)).toBe('eu');
    expect(() => regionFromId(9)).toThrow(RangeError);
  });

  it('computes COROS quarter-hour timezone offsets and validates bounds', () => {
    const fakeUtcPlus7 = { getTimezoneOffset: () => -420 } as Date;
    const fakeUtcMinus5 = { getTimezoneOffset: () => 300 } as Date;
    const fakeUtc0 = { getTimezoneOffset: () => 0 } as Date;
    expect(toCorosTimezone(fakeUtcPlus7)).toBe(28);
    expect(toCorosTimezone(fakeUtcMinus5)).toBe(-20);
    expect(Object.is(toCorosTimezone(fakeUtc0), 0)).toBe(true);
    expect(() => toCorosTimezone({ getTimezoneOffset: () => -900 } as Date)).toThrow(RangeError);
  });

  it('redacts tokens from error messages', () => {
    expect(redactToken('bad token secret-123 failed', 'secret-123')).toBe('bad token [redacted] failed');
  });
});

describe('COROS API client', () => {
  it('logs in with MD5-hashed password and resolves account region', async () => {
    let seenUrl = '';
    let seenBody: Record<string, unknown> = {};
    const mockFetch: FetchLike = async (input, init) => {
      seenUrl = String(input);
      seenBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return jsonResponse({
        result: '0000',
        message: 'OK',
        data: {
          accessToken: 'tok-abc',
          userId: 998877,
          email: 'runner@example.com',
          nickname: 'Runner',
          regionId: 3,
        },
      });
    };

    const session = await corosLogin({ email: ' runner@example.com ', password: 'secret' }, mockFetch);
    expect(seenUrl).toBe('https://teamcnapi.coros.com/account/login');
    expect(seenBody).toEqual({
      account: 'runner@example.com',
      accountType: 2,
      pwd: md5Hex('secret'),
    });
    expect(session).toEqual({
      accessToken: 'tok-abc',
      userId: '998877',
      region: 'eu',
      email: 'runner@example.com',
      nickname: 'Runner',
    });
  });

  it('verifies a session token and redacts leaked tokens in API error messages', async () => {
    const mockFetch: FetchLike = async () =>
      jsonResponse({ result: '1019', message: 'invalid accessToken tok-secret' }, 401);

    await expect(corosVerifyToken('tok-secret', 'en', mockFetch)).rejects.toThrow(CorosAuthError);
    try {
      await corosVerifyToken('tok-secret', 'en', mockFetch);
    } catch (e) {
      expect((e as Error).message).not.toContain('tok-secret');
      expect((e as Error).message).toContain('[redacted]');
    }
  });

  it('decodes salted STS credentials and surfaces CorosStsError on 401 signature rotation', async () => {
    const payload = {
      AccessKeyId: 'STS_KEY',
      SecretAccessKey: 'STS_SECRET',
      SessionToken: 'STS_TOKEN',
    };
    const encoded = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)));
    const salted = `${encoded.slice(0, 6)}${COROS_STS_SALT}${encoded.slice(6)}`;

    const okFetch: FetchLike = async () => jsonResponse({ code: 200, msg: 'ok', data: { credentials: salted } });
    const creds = await fetchCorosSts('en', okFetch);
    expect(creds).toEqual({
      accessKeyId: 'STS_KEY',
      secretAccessKey: 'STS_SECRET',
      securityToken: 'STS_TOKEN',
      region: 'us-west-1',
      bucket: 'coros-s3',
    });

    const errFetch: FetchLike = async () => jsonResponse({ code: 401, msg: 'signature error' }, 401);
    await expect(fetchCorosSts('en', errFetch)).rejects.toThrow(CorosStsError);
  });

  it('uploads FIT archive to AWS S3 (en) and registers activity/fit/import with AccessToken header', async () => {
    const calls: { url: string; method: string; headers: Record<string, string>; jsonParam?: Record<string, unknown> }[] = [];
    const stsRaw = bytesToBase64(
      new TextEncoder().encode(
        JSON.stringify({ AccessKeyId: 'K1', SecretAccessKey: 'S1', SessionToken: 'T1' }),
      ),
    );
    const fitBytes = new Uint8Array([14, 16, 1, 2, 3, 4]);
    const expectedMd5 = md5Hex(fitBytes);

    const mockFetch: FetchLike = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.startsWith('https://faq.coros.com/')) {
        calls.push({ url, method, headers });
        return jsonResponse({ code: 200, data: { credentials: `${COROS_STS_SALT}${stsRaw}` } });
      }
      if (url.includes('amazonaws.com')) {
        calls.push({ url, method, headers });
        expect(init?.body).toBeInstanceOf(ArrayBuffer);
        return new Response('', { status: 200 });
      }
      const fd = init?.body as FormData;
      const jsonParam = JSON.parse(String(fd.get('jsonParameter'))) as Record<string, unknown>;
      calls.push({ url, method, headers, jsonParam });
      return jsonResponse({ result: '0000', message: 'OK', data: { idString: 'job-99', status: 2 } });
    };

    const res = await uploadFitToCoros(
      {
        accessToken: 'tok-en',
        userId: 'u123',
        region: 'en',
        fitBytes,
        filename: 'joyofit-1760000000.fit',
        timezone: 28,
      },
      mockFetch,
    );

    expect(res).toEqual({ importId: 'job-99', status: 2, done: true, md5: expectedMd5 });
    expect(calls).toHaveLength(3);
    expect(calls[1]!.url).toBe(`https://coros-s3.s3.us-west-1.amazonaws.com/fit_zip/u123/${expectedMd5}.zip`);
    expect(calls[1]!.method).toBe('PUT');
    expect(calls[2]!.url).toBe('https://teamapi.coros.com/activity/fit/import');
    expect(calls[2]!.headers.AccessToken).toBe('tok-en');
    expect(calls[2]!.jsonParam).toMatchObject({
      source: 1,
      timezone: 28,
      bucket: 'coros-s3',
      md5: expectedMd5,
      object: `fit_zip/u123/${expectedMd5}.zip`,
      serviceName: 'aws',
      oriFileName: 'joyofit-1760000000.fit',
    });
  });

  it('uploads FIT archive to Aliyun OSS (cn) and reports processing when status != 2', async () => {
    const stsRaw = bytesToBase64(
      new TextEncoder().encode(
        JSON.stringify({ AccessKeyId: 'AK', AccessKeySecret: 'AS', SecurityToken: 'ST' }),
      ),
    );
    const fitBytes = new Uint8Array([9, 8, 7, 6]);
    const expectedMd5 = md5Hex(fitBytes);
    let ossUrl = '';
    let ossAuth = '';
    let importServiceName = '';

    const mockFetch: FetchLike = async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.startsWith('https://faq.coros.com/')) {
        return jsonResponse({ code: 200, data: { credentials: stsRaw } });
      }
      if (url.includes('aliyuncs.com')) {
        ossUrl = url;
        ossAuth = headers.Authorization ?? '';
        return new Response('', { status: 200 });
      }
      const fd = init?.body as FormData;
      importServiceName = (JSON.parse(String(fd.get('jsonParameter'))) as { serviceName: string }).serviceName;
      return jsonResponse({ result: '0000', message: 'OK', data: { id: 'job-cn', status: 1 } });
    };

    const res = await uploadFitToCoros(
      {
        accessToken: 'tok-cn',
        userId: 'u456',
        region: 'cn',
        fitBytes,
        filename: 'joyofit-1760000001.fit',
        timezone: 32,
      },
      mockFetch,
    );

    expect(ossUrl).toBe(`https://coros-oss.oss-cn-beijing.aliyuncs.com/fit_zip/u456/${expectedMd5}.zip`);
    expect(ossAuth).toStartWith('OSS AK:');
    expect(importServiceName).toBe('aliyun');
    expect(res).toEqual({ importId: 'job-cn', status: 1, done: false, md5: expectedMd5 });

    const failFetch: FetchLike = async () => jsonResponse({ result: '9999', message: 'bad file' });
    await expect(
      uploadFitToCoros(
        {
          accessToken: 'tok-cn',
          userId: 'u456',
          region: 'cn',
          fitBytes,
          filename: 'joyofit-1760000001.fit',
          timezone: 32,
        },
        async (input, init) => {
          const url = String(input);
          if (url.startsWith('https://teamcnapi.coros.com/')) return failFetch(input, init);
          return mockFetch(input, init);
        },
      ),
    ).rejects.toThrow(CorosApiError);
  });
});
