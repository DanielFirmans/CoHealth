import { md5 } from '@noble/hashes/legacy.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

function toBytes(input: string | Uint8Array): Uint8Array {
  return typeof input === 'string' ? utf8ToBytes(input) : input;
}

/** Computes the raw 16-byte MD5 digest of `input`. */
export function md5Bytes(input: string | Uint8Array): Uint8Array {
  return md5(toBytes(input));
}

/** Computes lowercase hex MD5 of `input`. */
export function md5Hex(input: string | Uint8Array): string {
  return bytesToHex(md5Bytes(input));
}

/** Computes base64-encoded MD5 digest (used by Aliyun OSS `Content-MD5`). */
export function md5Base64(input: string | Uint8Array): string {
  return bytesToBase64(md5Bytes(input));
}

/** Encodes raw bytes to standard base64 in pure TypeScript (Hermes & Bun safe). */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i]!;
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1]! : 0;
    const b2 = has2 ? bytes[i + 2]! : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triple >>> 18) & 0x3f];
    out += BASE64_ALPHABET[(triple >>> 12) & 0x3f];
    out += has1 ? BASE64_ALPHABET[(triple >>> 6) & 0x3f] : '=';
    out += has2 ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

/** Decodes a standard (or URL-safe, whitespace-tolerant) base64 string into bytes. */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (clean.length === 0) return new Uint8Array(0);
  if (clean.length % 4 !== 0) {
    throw new RangeError('Invalid base64 string length');
  }
  let pad = 0;
  if (clean.endsWith('==')) pad = 2;
  else if (clean.endsWith('=')) pad = 1;
  const byteLen = (clean.length / 4) * 3 - pad;
  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = decodeChar(clean.charCodeAt(i));
    const c1 = decodeChar(clean.charCodeAt(i + 1));
    const isPad2 = clean[i + 2] === '=';
    const isPad3 = clean[i + 3] === '=';
    const c2 = isPad2 ? 0 : decodeChar(clean.charCodeAt(i + 2));
    const c3 = isPad3 ? 0 : decodeChar(clean.charCodeAt(i + 3));
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[pos++] = (triple >>> 16) & 0xff;
    if (!isPad2 && pos < byteLen) out[pos++] = (triple >>> 8) & 0xff;
    if (!isPad3 && pos < byteLen) out[pos++] = triple & 0xff;
  }
  return out;
}

function decodeChar(code: number): number {
  const val = code < 128 ? BASE64_LOOKUP[code] : -1;
  if (val === undefined || val < 0) {
    throw new RangeError(`Invalid base64 character code: ${code}`);
  }
  return val;
}

/** Decodes a base64 string into a UTF-8 string in pure TypeScript. */
export function base64ToUtf8(b64: string): string {
  return new TextDecoder().decode(base64ToBytes(b64));
}
