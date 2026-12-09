import { describe, expect, it } from 'bun:test';
import { unzipSync } from 'fflate';

import { md5Hex } from './md5';
import { createCorosZip } from './zip';

describe('createCorosZip', () => {
  it('wraps a FIT payload under {md5}/{filename} and unpacks byte-for-byte with fflate', () => {
    const fitBytes = new Uint8Array([14, 16, 152, 8, 12, 0, 0, 0, 46, 70, 73, 84, 1, 2, 3, 4]);
    const md5 = md5Hex(fitBytes);
    const entryName = `${md5}/joyofit-1760000000.fit`;
    const zipBytes = createCorosZip(fitBytes, entryName, new Date('2026-10-15T12:00:00Z'));

    const entries = unzipSync(zipBytes);
    expect(Object.keys(entries)).toContain(`${md5}/`);
    expect(Object.keys(entries)).toContain(entryName);
    expect(Array.from(entries[entryName]!)).toEqual(Array.from(fitBytes));
  });

  it('supports non-ASCII filenames using UTF-8 header flag', () => {
    const data = new TextEncoder().encode('fit-payload');
    const zipBytes = createCorosZip(data, 'abc/lari-pagi-café.fit');
    const entries = unzipSync(zipBytes);
    expect(Array.from(entries['abc/lari-pagi-café.fit']!)).toEqual(Array.from(data));
  });
});
