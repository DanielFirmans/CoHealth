import { describe, expect, test } from 'bun:test';

import { parseMapMode } from './mapMode';

describe('mapModeStore', () => {
  test('parses valid 4 map modes and falls back to dark', () => {
    expect(parseMapMode('white')).toBe('white');
    expect(parseMapMode('dark')).toBe('dark');
    expect(parseMapMode('satellite')).toBe('satellite');
    expect(parseMapMode('hybrid')).toBe('hybrid');
    expect(parseMapMode('invalid')).toBe('dark');
    expect(parseMapMode(null)).toBe('dark');
  });
});
