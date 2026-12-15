import { describe, expect, test } from 'bun:test';

import type { WorkoutRow } from '@/db/queries';

import { buildPeriodSummary } from './reportsModel';

describe('buildPeriodSummary', () => {
  test('aggregates steps, goal days, workouts, and daily averages cleanly', () => {
    const d0 = 1_765_000_000;
    const days = [d0, d0 + 86400, d0 + 2 * 86400];
    const dailyTotals = new Map([
      [d0, { steps: 10_000, calories: 420_000 }],
      [d0 + 86400, { steps: 6_000, calories: 250_000 }],
    ]);
    const workouts: WorkoutRow[] = [
      {
        id: 1,
        workoutNumber: 1,
        start: d0 + 3600,
        end: d0 + 5400,
        sportType: 1,
        sportName: 'Run',
        duration: 1800,
        distance: 5000,
        calories: 320,
        avgHr: 150,
        maxHr: 170,
        steps: 4500,
        complete: true,
        imported: false,
      },
    ];
    const res = buildPeriodSummary({
      days,
      dailyTotals,
      workouts,
      stepGoal: 9000,
      dayLabels: ['Sun', 'Mon', 'Tue'],
    });
    expect(res.totalSteps).toBe(16_000);
    expect(res.dailyAvgSteps).toBe(8_000);
    expect(res.goalDaysReached).toBe(1);
    expect(res.exerciseMinutes).toBe(30);
    expect(res.workoutCount).toBe(1);
    expect(res.totalDistanceM).toBe(5000);
    expect(res.totalCalories).toBe(670);
    expect(res.dailyBars[0]?.steps).toBe(10_000);
  });
});
