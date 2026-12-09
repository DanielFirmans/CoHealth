import { describe, expect, it } from 'bun:test';

import { base64ToBytes, base64ToUtf8, bytesToBase64, md5Base64, md5Hex } from './md5';

describe('md5 and base64 helpers', () => {
  it('matches RFC 1321 MD5 test vectors', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0');
  });

  it('hashes only the slice of a Uint8Array with a non-zero byteOffset', () => {
    const backing = new Uint8Array([0x00, 0x61, 0x62, 0x63, 0xff]);
    const slice = backing.subarray(1, 4);
    expect(md5Hex(slice)).toBe('900150983cd24fb0d6963f7d28e17f72');
  });

  it('computes base64 MD5 digest matching standard base64 of the raw digest', () => {
    // MD5("abc") = 900150983cd24fb0d6963f7d28e17f72 -> kAFQmDzST7DWlj99KOF/cg==
    expect(md5Base64('abc')).toBe('kAFQmDzST7DWlj99KOF/cg==');
  });

  it('round-trips arbitrary bytes and UTF-8 strings through pure-TS base64', () => {
    const bytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
    const encoded = bytesToBase64(bytes);
    expect(Array.from(base64ToBytes(encoded))).toEqual(Array.from(bytes));

    const json = '{"AccessKeyId":"AKIA","Region":"us-west-1","Note":"Halo — CoHealth"}';
    const jsonB64 = bytesToBase64(new TextEncoder().encode(json));
    expect(base64ToUtf8(jsonB64)).toBe(json);
    expect(base64ToBytes('')).toEqual(new Uint8Array(0));
  });
});
