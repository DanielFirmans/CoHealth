import { describe, expect, test } from 'bun:test';

import { DEFAULT_UI_MODE, parseUiMode } from './uiMode';

describe('uiMode', () => {
  test('defaults to huawei and falls back cleanly on unknown values', () => {
    expect(DEFAULT_UI_MODE).toBe('huawei');
    expect(parseUiMode(null)).toBe('huawei');
    expect(parseUiMode(undefined)).toBe('huawei');
    expect(parseUiMode('other')).toBe('huawei');
    expect(parseUiMode('huawei')).toBe('huawei');
    expect(parseUiMode('classic')).toBe('classic');
  });
});
