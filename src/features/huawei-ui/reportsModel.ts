import type { WorkoutRow } from '@/db/queries';

export interface PeriodSummary {
  totalSteps: number;
  dailyAvgSteps: number;
  goalDaysReached: number;
  exerciseMinutes: number;
  totalCalories: number;
  workoutCount: number;
  totalDistanceM: number;
  dailyBars: { label: string; steps: number; exerciseMin: number }[];
}

/**
 * Computes weekly or monthly summary metrics from daily step counts and workouts.
 * `days` is an ordered array of local midnight timestamps (`startSec`) covering the window.
 */
export function buildPeriodSummary(options: {
  days: readonly number[];
  dailyTotals: ReadonlyMap<number, { steps: number; calories: number }>;
  workouts: readonly WorkoutRow[];
  stepGoal: number;
  dayLabels: readonly string[];
}): PeriodSummary {
  const { days, dailyTotals, workouts, stepGoal, dayLabels } = options;
  if (days.length === 0) {
    return {
      totalSteps: 0,
      dailyAvgSteps: 0,
      goalDaysReached: 0,
      exerciseMinutes: 0,
      totalCalories: 0,
      workoutCount: 0,
      totalDistanceM: 0,
      dailyBars: [],
    };
  }
  const startWindow = days[0];
  const endWindow = days[days.length - 1] + 86400;

  let totalSteps = 0;
  let activeDays = 0;
  let goalDaysReached = 0;
  let stepCaloriesKcal = 0;

  const exerciseByDay = new Map<number, number>();
  let exerciseSec = 0;
  let workoutCalories = 0;
  let workoutCount = 0;
  let totalDistanceM = 0;

  for (const w of workouts) {
    if (w.start < startWindow || w.start >= endWindow) continue;
    workoutCount += 1;
    exerciseSec += w.duration;
    workoutCalories += w.calories;
    totalDistanceM += w.distance;
    const d = new Date(w.start * 1000);
    d.setHours(0, 0, 0, 0);
    const dayKey = Math.floor(d.getTime() / 1000);
    exerciseByDay.set(dayKey, (exerciseByDay.get(dayKey) ?? 0) + Math.round(w.duration / 60));
  }

  const dailyBars = days.map((day, idx) => {
    const entry = dailyTotals.get(day);
    const steps = entry?.steps ?? 0;
    const kcal = Math.round((entry?.calories ?? 0) / 1000);
    totalSteps += steps;
    stepCaloriesKcal += kcal;
    if (steps > 0) activeDays += 1;
    if (steps >= stepGoal) goalDaysReached += 1;
    return {
      label: dayLabels[idx] ?? '',
      steps,
      exerciseMin: exerciseByDay.get(day) ?? 0,
    };
  });

  const denom = Math.max(1, activeDays || days.length);
  return {
    totalSteps,
    dailyAvgSteps: Math.round(totalSteps / denom),
    goalDaysReached,
    exerciseMinutes: Math.round(exerciseSec / 60),
    totalCalories: Math.max(stepCaloriesKcal, workoutCalories),
    workoutCount,
    totalDistanceM,
    dailyBars,
  };
}
