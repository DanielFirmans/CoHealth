import { describe, expect, it, mock } from 'bun:test';

const kv = new Map<string, string>();
mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, val: string) => {
      kv.set(key, val);
    },
    removeItemSync: (key: string) => {
      kv.delete(key);
    },
  },
}));

const { AI_FEATURE_KEY, COACH_FEATURE_KEY, getAiEnabled, getCoachEnabled, setAiEnabled, setCoachEnabled } = await import(
  './featureToggles'
);

describe('optional feature toggles', () => {
  it('defaults both Coach and CoHealth AI to disabled', () => {
    kv.clear();
    expect(getCoachEnabled()).toBe(false);
    expect(getAiEnabled()).toBe(false);
  });

  it('persists enabling and disabling independently', () => {
    kv.clear();
    setCoachEnabled(true);
    expect(kv.get(COACH_FEATURE_KEY)).toBe('1');
    expect(getCoachEnabled()).toBe(true);
    expect(getAiEnabled()).toBe(false);

    setAiEnabled(true);
    expect(kv.get(AI_FEATURE_KEY)).toBe('1');
    expect(getAiEnabled()).toBe(true);

    setCoachEnabled(false);
    expect(kv.has(COACH_FEATURE_KEY)).toBe(false);
    expect(getCoachEnabled()).toBe(false);
    expect(getAiEnabled()).toBe(true);
  });
});
