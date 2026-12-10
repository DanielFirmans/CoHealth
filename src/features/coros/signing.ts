import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import { bytesToBase64, md5Base64 } from './md5';

export interface BucketCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  securityToken: string;
  region?: string;
  bucket: string;
  service?: 'aws' | 'aliyun';
}

export const ZIP_CONTENT_TYPE = 'application/zip';

function toBytes(data: Uint8Array | string): Uint8Array {
  return typeof data === 'string' ? utf8ToBytes(data) : data;
}

/** Lowercase hex SHA-256 digest in pure JS (safe on Hermes without WebCrypto). */
export function sha256Hex(data: Uint8Array | string): string {
  return bytesToHex(sha256(toBytes(data)));
}

function hmacSha256(key: Uint8Array | string, data: string): Uint8Array {
  return hmac(sha256, toBytes(key), utf8ToBytes(data));
}

/**
 * Builds AWS S3 SigV4 PUT headers (`Authorization`, `x-amz-date`, `x-amz-content-sha256`, `x-amz-security-token`, `Content-Type`).
 * `host` is included in the signature's canonical headers as required by SigV4, and omitted from the returned fetch headers
 * so the runtime sets `Host` from the request URL.
 */
export function buildAwsS3PutHeaders(
  creds: BucketCredentials,
  region: string,
  host: string,
  key: string,
  body: Uint8Array,
  now: Date = new Date(),
): Record<string, string> {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '').slice(0, 15) + 'Z';
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const securityToken = creds.securityToken.trim();
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token';
  const canonicalHeaders =
    `content-type:${ZIP_CONTENT_TYPE}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n` +
    `x-amz-security-token:${securityToken}\n`;

  const canonicalRequest = ['PUT', `/${encodedKey}`, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmacSha256(`AWS4${creds.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = bytesToHex(hmacSha256(kSigning, stringToSign));

  return {
    'Content-Type': ZIP_CONTENT_TYPE,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    'x-amz-security-token': securityToken,
    Authorization: `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** Builds Aliyun OSS V1 STS PUT headers (`Authorization`, `Content-MD5`, `Content-Type`, `Date`, `x-oss-security-token`). */
export function buildAliyunOssPutHeaders(
  creds: BucketCredentials,
  bucket: string,
  key: string,
  body: Uint8Array,
  now: Date = new Date(),
): Record<string, string> {
  const contentMd5 = md5Base64(body);
  const date = now.toUTCString();
  const securityToken = creds.securityToken.trim();
  const stringToSign = `PUT\n${contentMd5}\n${ZIP_CONTENT_TYPE}\n${date}\nx-oss-security-token:${securityToken}\n/${bucket}/${key}`;
  const signature = bytesToBase64(hmac(sha1, utf8ToBytes(creds.secretAccessKey), utf8ToBytes(stringToSign)));

  return {
    Authorization: `OSS ${creds.accessKeyId}:${signature}`,
    'Content-MD5': contentMd5,
    'Content-Type': ZIP_CONTENT_TYPE,
    Date: date,
    'x-oss-security-token': securityToken,
  };
}
