import { describe, expect, it } from 'bun:test';

import { openMemoryDb } from '@/cloud/syncTestKit';

import {
  clearCorosConnection,
  clearCorosManualUpload,
  corosUploadSummary,
  ensureCorosSchema,
  getCorosSettings,
  getCorosUpload,
  listCorosAutoUploadCandidates,
  markCorosManualUpload,
  saveCorosConnection,
  saveCorosUpload,
  setCorosAutoUpload,
} from './store';

function addWorkout(
  raw: ReturnType<typeof openMemoryDb>['raw'],
  opts: { start: number; end: number; complete?: number; imported?: number },
) {
  raw
    .query(
      `INSERT INTO workouts (workout_number, start, end, sport_type, sport_name, duration, distance, calories, steps, complete, imported, summary_json)
       VALUES (1, ?, ?, 1, 'run', 600, 1000, 50, 100, ?, ?, '{}')`,
    )
    .run(opts.start, opts.end, opts.complete ?? 1, opts.imported ?? 0);
}

describe('COROS SQLite store', () => {
  it('persists connection settings, clears non-manual uploads when user changes or disconnects, and toggles autoUpload', async () => {
    const { db } = openMemoryDb();
    await ensureCorosSchema(db);

    expect(await getCorosSettings(db)).toEqual({
      connectedAt: null,
      userId: null,
      region: 'en',
      email: null,
      nickname: null,
      autoUpload: true,
    });

    await saveCorosConnection(db, {
      userId: 'u1',
      region: 'eu',
      email: 'a@example.com',
      nickname: 'Runner A',
      connectedAt: 1_760_000_000,
    });
    await setCorosAutoUpload(db, false);
    expect(await getCorosSettings(db)).toEqual({
      connectedAt: 1_760_000_000,
      userId: 'u1',
      region: 'eu',
      email: 'a@example.com',
      nickname: 'Runner A',
      autoUpload: false,
    });

    await saveCorosUpload(db, {
      workoutStart: 1000,
      status: 'done',
      importId: 'imp1',
      md5: 'abcd',
      error: null,
      attempts: 1,
      updatedAt: 1_760_000_010,
    });
    await markCorosManualUpload(db, 2000, 1_760_000_020);

    // Switching to another COROS user resets API uploads but keeps manual marks.
    await saveCorosConnection(db, {
      userId: 'u2',
      region: 'en',
      email: 'b@example.com',
      nickname: 'Runner B',
      connectedAt: 1_760_000_100,
    });
    expect(await getCorosUpload(db, 1000)).toBeNull();
    expect((await getCorosUpload(db, 2000))?.status).toBe('manual');

    await clearCorosConnection(db);
    expect((await getCorosSettings(db)).connectedAt).toBeNull();
    expect((await getCorosUpload(db, 2000))?.status).toBe('manual');

    await clearCorosManualUpload(db, 2000);
    expect(await getCorosUpload(db, 2000)).toBeNull();
  });

  it('summarizes uploads for Sources and filters auto-upload candidates accurately', async () => {
    const { raw, db } = openMemoryDb();
    await ensureCorosSchema(db);

    const connectedAt = 1_760_000_000;
    // Before connect -> ignored by auto-upload
    addWorkout(raw, { start: connectedAt - 1000, end: connectedAt - 400 });
    // Imported -> ignored by auto-upload
    addWorkout(raw, { start: connectedAt + 100, end: connectedAt + 700, imported: 1 });
    // Incomplete -> ignored by auto-upload
    addWorkout(raw, { start: connectedAt + 1000, end: connectedAt + 1600, complete: 0 });
    // Eligible fresh workout
    addWorkout(raw, { start: connectedAt + 2000, end: connectedAt + 2600 });
    // Eligible processing workout
    addWorkout(raw, { start: connectedAt + 3000, end: connectedAt + 3600 });
    await saveCorosUpload(db, {
      workoutStart: connectedAt + 3000,
      status: 'processing',
      importId: 'imp3',
      md5: 'm3',
      error: null,
      attempts: 1,
      updatedAt: connectedAt + 3700,
    });
    // Exhausted failed workout (attempts == 3) -> ignored by auto-upload
    addWorkout(raw, { start: connectedAt + 4000, end: connectedAt + 4600 });
    await saveCorosUpload(db, {
      workoutStart: connectedAt + 4000,
      status: 'failed',
      importId: null,
      md5: null,
      error: 'timeout',
      attempts: 3,
      updatedAt: connectedAt + 4700,
    });
    // Done workout
    addWorkout(raw, { start: connectedAt + 5000, end: connectedAt + 5600 });
    await saveCorosUpload(db, {
      workoutStart: connectedAt + 5000,
      status: 'done',
      importId: 'imp5',
      md5: 'm5',
      error: null,
      attempts: 1,
      updatedAt: connectedAt + 5700,
    });

    const candidates = await listCorosAutoUploadCandidates(db, connectedAt);
    expect(candidates.map((c) => c.start)).toEqual([connectedAt + 2000, connectedAt + 3000]);

    const summary = await corosUploadSummary(db, connectedAt);
    expect(summary).toEqual({
      lastDoneAt: connectedAt + 5700,
      done: 1,
      failed: 1,
    });
  });
});
