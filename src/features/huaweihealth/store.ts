import type { SQLiteDatabase } from 'expo-sqlite';

import { setCloudState } from '@/db/cloud';

export type HuaweiUploadStatus = 'done' | 'failed';

export interface HuaweiUploadRow {
  workoutStart: number;
  status: HuaweiUploadStatus;
  recordId: string | null;
  error: string | null;
  attempts: number;
  updatedAt: number;
}

export interface HuaweiHealthSettings {
  autoSync: boolean;
  pushSteps: boolean;
  lastSyncAt: number | null;
  lastPulledWorkouts: number;
  lastPushedWorkouts: number;
  lastPushedSteps: number;
}

export const MAX_HUAWEI_PUSH_ATTEMPTS = 3;

const SCHEMA = `CREATE TABLE IF NOT EXISTS huawei_health_upload (
  workout_start INTEGER PRIMARY KEY NOT NULL,
  status TEXT NOT NULL,
  record_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)`;

export async function ensureHuaweiHealthSchema(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(SCHEMA);
}

const UPLOAD_COLUMNS = `workout_start AS workoutStart, status, record_id AS recordId, error, attempts, updated_at AS updatedAt`;

export async function getHuaweiUpload(
  db: Pick<SQLiteDatabase, 'getFirstAsync'>,
  workoutStart: number,
): Promise<HuaweiUploadRow | null> {
  return (
    (await db.getFirstAsync<HuaweiUploadRow>(
      `SELECT ${UPLOAD_COLUMNS} FROM huawei_health_upload WHERE workout_start = ?`,
      workoutStart,
    )) ?? null
  );
}

export async function saveHuaweiUpload(
  db: SQLiteDatabase,
  row: Omit<HuaweiUploadRow, 'updatedAt'> & { updatedAt?: number },
): Promise<HuaweiUploadRow> {
  const updatedAt = row.updatedAt ?? Math.floor(Date.now() / 1000);
  await db.runAsync(
    `INSERT INTO huawei_health_upload (workout_start, status, record_id, error, attempts, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(workout_start) DO UPDATE SET status = excluded.status, record_id = excluded.record_id,
       error = excluded.error, attempts = excluded.attempts, updated_at = excluded.updated_at`,
    row.workoutStart,
    row.status,
    row.recordId,
    row.error,
    row.attempts,
    updatedAt,
  );
  return {
    workoutStart: row.workoutStart,
    status: row.status,
    recordId: row.recordId,
    error: row.error,
    attempts: row.attempts,
    updatedAt,
  };
}

export async function clearHuaweiUploads(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM huawei_health_upload');
}

/** Complete workouts not yet sent to Huawei Health Kit (newest or oldest first — oldest first so order matches history). */
export function listHuaweiPushCandidates(
  db: Pick<SQLiteDatabase, 'getAllAsync'>,
  connectedAtSec = 0,
  limit = 20,
): Promise<{ id: number; start: number; imported: number; summaryJson: string }[]> {
  return db.getAllAsync<{ id: number; start: number; imported: number; summaryJson: string }>(
    `SELECT w.id AS id, w.start AS start, w.imported AS imported, w.summary_json AS summaryJson
     FROM workouts w LEFT JOIN huawei_health_upload u ON u.workout_start = w.start
     WHERE w.complete != 0 AND w."end" > ?
       AND (u.workout_start IS NULL OR (u.status = 'failed' AND u.attempts < ?))
     ORDER BY w.start
     LIMIT ?`,
    connectedAtSec,
    MAX_HUAWEI_PUSH_ATTEMPTS,
    limit,
  );
}

export interface HuaweiUploadSummary {
  lastDoneAt: number | null;
  done: number;
  failed: number;
}

export async function huaweiUploadSummary(
  db: Pick<SQLiteDatabase, 'getFirstAsync'>,
  sinceSec: number,
): Promise<HuaweiUploadSummary> {
  const row = await db.getFirstAsync<{ lastDoneAt: number | null; done: number | null; failed: number | null }>(
    `SELECT MAX(CASE WHEN status = 'done' THEN updated_at END) AS lastDoneAt,
            SUM(CASE WHEN status = 'done' AND updated_at >= ? THEN 1 ELSE 0 END) AS done,
            SUM(CASE WHEN status = 'failed' AND updated_at >= ? THEN 1 ELSE 0 END) AS failed
     FROM huawei_health_upload`,
    sinceSec,
    sinceSec,
  );
  return { lastDoneAt: row?.lastDoneAt ?? null, done: row?.done ?? 0, failed: row?.failed ?? 0 };
}

function numOrZero(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function getHuaweiHealthSettings(
  db: Pick<SQLiteDatabase, 'getAllAsync'>,
): Promise<HuaweiHealthSettings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM cloud_state WHERE key LIKE 'huawei_health_%'",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const lastSyncRaw = Number(map.get('huawei_health_last_sync_at'));
  return {
    autoSync: map.get('huawei_health_auto_sync') !== '0',
    pushSteps: map.get('huawei_health_push_steps') !== '0',
    lastSyncAt: Number.isFinite(lastSyncRaw) && lastSyncRaw > 0 ? lastSyncRaw : null,
    lastPulledWorkouts: numOrZero(map.get('huawei_health_last_pulled')),
    lastPushedWorkouts: numOrZero(map.get('huawei_health_last_pushed')),
    lastPushedSteps: numOrZero(map.get('huawei_health_last_steps_pushed')),
  };
}

export function setHuaweiHealthAutoSync(db: SQLiteDatabase, on: boolean): Promise<void> {
  return setCloudState(db, { huawei_health_auto_sync: on ? '1' : '0' });
}

export function setHuaweiHealthPushSteps(db: SQLiteDatabase, on: boolean): Promise<void> {
  return setCloudState(db, { huawei_health_push_steps: on ? '1' : '0' });
}

export function saveHuaweiSyncCounters(
  db: SQLiteDatabase,
  counters: { lastSyncAt: number; pulledWorkouts: number; pushedWorkouts: number; pushedSteps: number },
): Promise<void> {
  return setCloudState(db, {
    huawei_health_last_sync_at: String(counters.lastSyncAt),
    huawei_health_last_pulled: String(counters.pulledWorkouts),
    huawei_health_last_pushed: String(counters.pushedWorkouts),
    huawei_health_last_steps_pushed: String(counters.pushedSteps),
  });
}

export async function getStepsPushedUntil(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<number | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM cloud_state WHERE key = 'huawei_health_steps_pushed_until'",
  );
  if (!row) return null;
  const n = Number(row.value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function setStepsPushedUntil(db: SQLiteDatabase, sec: number): Promise<void> {
  return setCloudState(db, { huawei_health_steps_pushed_until: String(sec) });
}

export async function clearHuaweiHealthState(db: SQLiteDatabase): Promise<void> {
  await setCloudState(db, {
    huawei_health_last_sync_at: null,
    huawei_health_last_pulled: null,
    huawei_health_last_pushed: null,
    huawei_health_last_steps_pushed: null,
    huawei_health_steps_pushed_until: null,
  });
  await clearHuaweiUploads(db);
}
