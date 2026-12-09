import { describe, expect, test } from 'bun:test';

import { openMemoryDb } from '@/cloud/syncTestKit';

import {
  isHuaweiOriginWorkout,
  pushPendingWorkoutsToHuawei,
  pushStepsToHuawei,
  pushWorkoutToHuawei,
  WRITE_SCOPE,
  workoutToHuaweiPayload,
} from './push';
import { ensureHuaweiHealthSchema } from './store';

describe('huaweihealth/push', () => {
  test('isHuaweiOriginWorkout detects huawei-health-kit and huawei-export imports only', () => {
    expect(isHuaweiOriginWorkout({ imported: true }, JSON.stringify({ source: 'huawei-health-kit' }))).toBe(true);
    expect(isHuaweiOriginWorkout({ imported: true }, JSON.stringify({ source: 'huawei-export' }))).toBe(true);
    expect(isHuaweiOriginWorkout({ imported: false }, JSON.stringify({ source: 'huawei-health-kit' }))).toBe(false);
    expect(isHuaweiOriginWorkout({ imported: true }, JSON.stringify({ source: 'fit' }))).toBe(false);
    expect(isHuaweiOriginWorkout({ imported: false }, '{}')).toBe(false);
  });

  test('workoutToHuaweiPayload builds ms/ns units and filters details by granted scopes', () => {
    const workout = {
      id: 1,
      workoutNumber: 1,
      start: 1_750_000_000,
      end: 1_750_001_800,
      sportType: 1,
      sportName: 'Running',
      duration: 1800,
      distance: 5000,
      calories: 320,
      avgHr: 152,
      maxHr: 175,
      steps: 4500,
      complete: true,
      imported: false,
    };
    const points = [
      { ts: 1_750_000_010, lat: -6.2, lon: 106.8, alt: 15, hr: 145, speed: 3.1, cadence: 170, stride: null, power: null },
      { ts: 1_750_000_020, lat: null, lon: null, alt: null, hr: 155, speed: null, cadence: null, stride: null, power: null },
    ];

    const payload = workoutToHuaweiPayload(
      workout,
      points,
      420,
      [WRITE_SCOPE.activityRecord, WRITE_SCOPE.activity, WRITE_SCOPE.location],
      { heartRate: 'col-hr', location: 'col-loc', speed: 'col-spd', cadence: 'col-cad', altitude: 'col-alt' },
    );

    expect(payload.id).toBe('cohealth-1750000000');
    expect(payload.startTime).toBe(1_750_000_000_000);
    expect(payload.endTime).toBe(1_750_001_800_000);
    expect(payload.timeZone).toBe('+0700');
    expect(payload.activityType).toBe(56);
    expect(payload.details?.map((d) => d.dataCollectorId)).toEqual(['col-hr', 'col-spd', 'col-cad', 'col-alt', 'col-loc']);

    const noLocationPayload = workoutToHuaweiPayload(
      workout,
      points,
      420,
      [WRITE_SCOPE.activityRecord, WRITE_SCOPE.activity],
      { heartRate: 'col-hr', location: 'col-loc' },
    );
    expect(noLocationPayload.details?.map((d) => d.dataCollectorId)).toEqual(['col-hr']);
  });

  test('pushPendingWorkoutsToHuawei skips Huawei-origin rows and uploads watch rows', async () => {
    const { raw, db } = openMemoryDb();
    await ensureHuaweiHealthSchema(db);
    raw
      .query(
        `INSERT INTO workouts (workout_number, start, end, sport_type, sport_name, duration, distance, calories, steps, complete, imported, summary_json)
         VALUES (1, 1000, 1600, 1, 'Running', 600, 1000, 80, 900, 1, 0, '{}'),
                (2, 2000, 2600, 1, 'Running', 600, 1000, 80, 900, 1, 1, '{"source":"huawei-health-kit"}')`,
      )
      .run();

    const uploadedIds: string[] = [];
    const client = {
      async createDataCollector() {
        return { id: 'col-1' };
      },
      async upsertActivityRecord(records: { id: string }[]) {
        for (const r of records) uploadedIds.push(r.id);
      },
    };

    const res = await pushPendingWorkoutsToHuawei(db, client, [WRITE_SCOPE.activityRecord], 420);
    expect(res).toEqual({ pushed: 1, failed: 0 });
    expect(uploadedIds).toEqual(['cohealth-1000']);

    const manualRes = await pushWorkoutToHuawei(db, client, 1, [WRITE_SCOPE.activityRecord], 420);
    expect(manualRes.status).toBe('done');
  });

  test('pushStepsToHuawei uploads non-imported step minutes and advances cursor', async () => {
    const { raw, db } = openMemoryDb();
    await ensureHuaweiHealthSchema(db);
    raw
      .query(
        `INSERT INTO step_samples (timestamp, steps, calories, distance, imported)
         VALUES (9900, 42, 2, 30, 0),
                (9960, 55, 3, 40, 1),
                (10020, 60, 3, 45, 0)`,
      )
      .run();

    const calls: { id: string; count: number }[] = [];
    const client = {
      async createDataCollector() {
        return { id: 'col-steps' };
      },
      async upsertSampleSet(id: string, _s: number, _e: number, set: { samplePoints: unknown[] }) {
        calls.push({ id, count: set.samplePoints.length });
      },
    };

    const count = await pushStepsToHuawei(db, client, [WRITE_SCOPE.steps], 10_100);
    expect(count).toBe(2);
    expect(calls).toEqual([{ id: 'col-steps', count: 2 }]);
  });
});
