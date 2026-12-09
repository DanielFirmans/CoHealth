import { describe, expect, test } from 'bun:test';

import { openMemoryDb } from '@/cloud/syncTestKit';

import {
  clearHuaweiHealthState,
  ensureHuaweiHealthSchema,
  getHuaweiHealthSettings,
  getHuaweiUpload,
  getStepsPushedUntil,
  huaweiUploadSummary,
  listHuaweiPushCandidates,
  saveHuaweiSyncCounters,
  saveHuaweiUpload,
  setHuaweiHealthAutoSync,
  setHuaweiHealthPushSteps,
  setStepsPushedUntil,
} from './store';

describe('huaweihealth/store', () => {
  test('settings defaults, toggles, and sync counters round-trip cleanly', async () => {
    const { db } = openMemoryDb();
    await ensureHuaweiHealthSchema(db);

    expect(await getHuaweiHealthSettings(db)).toEqual({
      autoSync: true,
      pushSteps: true,
      lastSyncAt: null,
      lastPulledWorkouts: 0,
      lastPushedWorkouts: 0,
      lastPushedSteps: 0,
    });

    await setHuaweiHealthAutoSync(db, false);
    await setHuaweiHealthPushSteps(db, false);
    await saveHuaweiSyncCounters(db, {
      lastSyncAt: 1_750_000_000,
      pulledWorkouts: 3,
      pushedWorkouts: 2,
      pushedSteps: 45,
    });
    await setStepsPushedUntil(db, 1_750_000_120);

    expect(await getHuaweiHealthSettings(db)).toEqual({
      autoSync: false,
      pushSteps: false,
      lastSyncAt: 1_750_000_000,
      lastPulledWorkouts: 3,
      lastPushedWorkouts: 2,
      lastPushedSteps: 45,
    });
    expect(await getStepsPushedUntil(db)).toBe(1_750_000_120);

    await clearHuaweiHealthState(db);
    expect(await getStepsPushedUntil(db)).toBeNull();
    expect((await getHuaweiHealthSettings(db)).lastSyncAt).toBeNull();
  });

  test('upload rows, summary, and push candidate retry cap work', async () => {
    const { raw, db } = openMemoryDb();
    await ensureHuaweiHealthSchema(db);

    raw
      .query(
        `INSERT INTO workouts (workout_number, start, end, sport_type, sport_name, duration, distance, calories, steps, complete, imported, summary_json)
         VALUES (1, 1000, 1600, 1, 'run', 600, 1000, 60, 200, 1, 0, '{}'),
                (2, 2000, 2600, 1, 'run', 600, 1000, 60, 200, 1, 0, '{}'),
                (3, 3000, 3600, 1, 'run', 600, 1000, 60, 200, 1, 0, '{}')`,
      )
      .run();

    await saveHuaweiUpload(db, { workoutStart: 1000, status: 'done', recordId: 'cohealth-1000', error: null, attempts: 1, updatedAt: 5000 });
    await saveHuaweiUpload(db, { workoutStart: 2000, status: 'failed', recordId: null, error: 'timeout', attempts: 2, updatedAt: 5100 });
    await saveHuaweiUpload(db, { workoutStart: 3000, status: 'failed', recordId: null, error: 'bad', attempts: 3, updatedAt: 5200 });

    const row = await getHuaweiUpload(db, 1000);
    expect(row?.recordId).toBe('cohealth-1000');

    const candidates = await listHuaweiPushCandidates(db, 0, 20);
    expect(candidates.map((c) => c.start)).toEqual([2000]);

    const summary = await huaweiUploadSummary(db, 4900);
    expect(summary).toEqual({ lastDoneAt: 5000, done: 1, failed: 2 });
  });
});
