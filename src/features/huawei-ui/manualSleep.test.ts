import { describe, expect, test } from 'bun:test';

import { buildManualSleepSpan } from './manualSleep';

describe('buildManualSleepSpan', () => {
  test('places overnight bedtime on previous day and computes duration', () => {
    const wake = new Date(2026, 11, 15, 12, 0, 0);
    const span = buildManualSleepSpan({ wakeDate: wake, bedHour: 23, bedMinute: 15, wakeHour: 6, wakeMinute: 45 });
    expect(span).not.toBeNull();
    expect(span?.durationMin).toBe(7 * 60 + 30);
    expect((span?.endSec ?? 0) - (span?.startSec ?? 0)).toBe((7 * 60 + 30) * 60);
  });

  test('keeps same-day sleep when bedtime is after midnight', () => {
    const wake = new Date(2026, 11, 15, 12, 0, 0);
    const span = buildManualSleepSpan({ wakeDate: wake, bedHour: 1, bedMinute: 0, wakeHour: 7, wakeMinute: 30 });
    expect(span?.durationMin).toBe(6 * 60 + 30);
  });

  test('rejects invalid hours or unrealistically short/long durations', () => {
    const wake = new Date(2026, 11, 15);
    expect(buildManualSleepSpan({ wakeDate: wake, bedHour: 24, bedMinute: 0, wakeHour: 7, wakeMinute: 0 })).toBeNull();
    expect(buildManualSleepSpan({ wakeDate: wake, bedHour: 7, bedMinute: 0, wakeHour: 7, wakeMinute: 5 })).toBeNull();
  });
});
