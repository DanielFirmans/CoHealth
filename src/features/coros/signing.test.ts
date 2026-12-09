import { describe, expect, it } from 'bun:test';

import { buildAliyunOssPutHeaders, buildAwsS3PutHeaders, sha256Hex, type BucketCredentials } from './signing';

const CREDS: BucketCredentials = {
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  securityToken: 'IQoJb3JpZ2luX2VjECoaCXVzLXdlc3QtMSJH',
  region: 'us-west-1',
  bucket: 'coros-s3',
};

describe('COROS cloud storage request signing (pure JS)', () => {
  it('computes SHA-256 hex digest deterministically', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('builds AWS S3 SigV4 PUT headers without forbidden Host or Content-Length headers', () => {
    const body = new Uint8Array([1, 2, 3, 4]);
    const now = new Date('2026-10-15T08:30:00Z');
    const headers = buildAwsS3PutHeaders(
      CREDS,
      'us-west-1',
      'coros-s3.s3.us-west-1.amazonaws.com',
      'fit_zip/12345/abcd.zip',
      body,
      now,
    );

    expect(headers['Content-Type']).toBe('application/zip');
    expect(headers['x-amz-date']).toBe('20261015T083000Z');
    expect(headers['x-amz-content-sha256']).toBe(sha256Hex(body));
    expect(headers['x-amz-security-token']).toBe(CREDS.securityToken);
    expect(headers.Authorization).toStartWith(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20261015/us-west-1/s3/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token, Signature=',
    );
    expect(headers.Authorization!.split('Signature=')[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(headers.Host).toBeUndefined();
    expect(headers['Content-Length']).toBeUndefined();
  });

  it('builds Aliyun OSS V1 PUT headers with Content-MD5 and HMAC-SHA1 signature', () => {
    const body = new TextEncoder().encode('abc');
    const now = new Date('2026-10-15T08:30:00Z');
    const headers = buildAliyunOssPutHeaders(
      { ...CREDS, bucket: 'coros-oss', region: undefined },
      'coros-oss',
      'fit_zip/12345/abcd.zip',
      body,
      now,
    );

    expect(headers['Content-Type']).toBe('application/zip');
    expect(headers['Content-MD5']).toBe('kAFQmDzST7DWlj99KOF/cg==');
    expect(headers.Date).toBe('Thu, 15 Oct 2026 08:30:00 GMT');
    expect(headers['x-oss-security-token']).toBe(CREDS.securityToken);
    expect(headers.Authorization).toMatch(/^OSS AKIAIOSFODNN7EXAMPLE:[A-Za-z0-9+/]+={0,2}$/);
  });
});
