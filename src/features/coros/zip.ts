/**
 * Minimal stored-mode (uncompressed) ZIP writer for COROS Training Hub activity upload.
 * COROS expects the activity file inside `{md5}.zip` under `{md5}/{originalFilename}`.
 */

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const METHOD_STORED = 0;
const VERSION_NEEDED = 20;
const VERSION_MADE_BY = 20;
const FLAG_UTF8_NAME = 0x0800;
const DOS_ATTR_DIRECTORY = 0x10;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const EOCD_SIZE = 22;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date: Date): { date: number; time: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { date: dosDate, time: dosTime };
}

function flagsFor(name: Uint8Array): number {
  for (let i = 0; i < name.length; i++) {
    if (name[i]! >= 0x80) return FLAG_UTF8_NAME;
  }
  return 0;
}

interface ZipEntry {
  name: Uint8Array;
  body: Uint8Array;
  crc: number;
  isDirectory: boolean;
  flags: number;
  offset: number;
}

/** Builds an uncompressed ZIP archive containing `entryName` (and its parent directory entry if nested). */
export function createCorosZip(content: Uint8Array, entryName: string, date: Date = new Date()): Uint8Array {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];

  const slash = entryName.lastIndexOf('/');
  if (slash !== -1) {
    const dirName = encoder.encode(entryName.slice(0, slash + 1));
    entries.push({
      name: dirName,
      body: new Uint8Array(0),
      crc: 0,
      isDirectory: true,
      flags: flagsFor(dirName),
      offset: 0,
    });
  }

  const fileName = encoder.encode(entryName);
  entries.push({
    name: fileName,
    body: content,
    crc: crc32(content),
    isDirectory: false,
    flags: flagsFor(fileName),
    offset: 0,
  });

  const localSize = entries.reduce((sum, e) => sum + LOCAL_HEADER_SIZE + e.name.length + e.body.length, 0);
  const centralSize = entries.reduce((sum, e) => sum + CENTRAL_HEADER_SIZE + e.name.length, 0);
  const out = new Uint8Array(localSize + centralSize + EOCD_SIZE);
  const view = new DataView(out.buffer);
  const dos = toDosDateTime(date);
  let pos = 0;

  for (const entry of entries) {
    entry.offset = pos;
    view.setUint32(pos, LOCAL_FILE_HEADER, true);
    view.setUint16(pos + 4, VERSION_NEEDED, true);
    view.setUint16(pos + 6, entry.flags, true);
    view.setUint16(pos + 8, METHOD_STORED, true);
    view.setUint16(pos + 10, dos.time, true);
    view.setUint16(pos + 12, dos.date, true);
    view.setUint32(pos + 14, entry.crc, true);
    view.setUint32(pos + 18, entry.body.length, true);
    view.setUint32(pos + 22, entry.body.length, true);
    view.setUint16(pos + 26, entry.name.length, true);
    view.setUint16(pos + 28, 0, true);
    pos += LOCAL_HEADER_SIZE;
    out.set(entry.name, pos);
    pos += entry.name.length;
    out.set(entry.body, pos);
    pos += entry.body.length;
  }

  const centralStart = pos;
  for (const entry of entries) {
    view.setUint32(pos, CENTRAL_DIRECTORY_HEADER, true);
    view.setUint16(pos + 4, VERSION_MADE_BY, true);
    view.setUint16(pos + 6, VERSION_NEEDED, true);
    view.setUint16(pos + 8, entry.flags, true);
    view.setUint16(pos + 10, METHOD_STORED, true);
    view.setUint16(pos + 12, dos.time, true);
    view.setUint16(pos + 14, dos.date, true);
    view.setUint32(pos + 16, entry.crc, true);
    view.setUint32(pos + 20, entry.body.length, true);
    view.setUint32(pos + 24, entry.body.length, true);
    view.setUint16(pos + 28, entry.name.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, entry.isDirectory ? DOS_ATTR_DIRECTORY : 0, true);
    view.setUint32(pos + 42, entry.offset, true);
    pos += CENTRAL_HEADER_SIZE;
    out.set(entry.name, pos);
    pos += entry.name.length;
  }

  view.setUint32(pos, END_OF_CENTRAL_DIRECTORY, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, entries.length, true);
  view.setUint16(pos + 10, entries.length, true);
  view.setUint32(pos + 12, pos - centralStart, true);
  view.setUint32(pos + 16, centralStart, true);
  view.setUint16(pos + 20, 0, true);

  return out;
}
