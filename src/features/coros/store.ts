import type { SQLiteDatabase } from 'expo-sqlite';

import { setCloudState } from '@/db/cloud';
import { isCorosRegion, type CorosRegion } from './constants';

export type CorosUploadStatus = 'processing' | 'done' | 'failed' | 'manual';

export interface CorosUploadRow {
  workoutStart: number;
  status: CorosUploadStatus;
  importId: string | null;
  md5: string | null;
  error: string | null;
  attempts: number;
  updatedAt: number;
}

export interface CorosSettings {
  connectedAt: number | null;
  userId: string | null;
  region: CorosRegion;
  email: string | null;
  nickname: string | null;
  autoUpload: boolean;
}

export const MAX_COROS_AUTO_ATTEMPTS = 3;

const SCHEMA = `CREATE TABLE IF NOT EXISTS coros_upload (
  workout_start INTEGER PRIMARY KEY NOT NULL,
  status TEXT NOT NULL,
  import_id TEXT,
  md5 TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)`;

export async function ensureCorosSchema(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(SCHEMA);
}

export async function getCorosSettings(db: Pick<SQLiteDatabase, 'getAllAsync'>): Promise<CorosSettings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM cloud_state WHERE key LIKE 'coros_%'",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const connectedAt = Number(map.get('coros_connected_at'));
  const rawRegion = map.get('coros_region');
  const userId = map.get('coros_user_id') ?? null;
  return {
    connectedAt: Number.isFinite(connectedAt) && connectedAt > 0 ? connectedAt : null,
    userId,
    region: isCorosRegion(rawRegion) ? rawRegion : 'en',
    email: map.get('coros_email') ?? null,
    nickname: map.get('coros_nickname') ?? null,
    autoUpload: map.get('coros_auto_upload') !== '0',
  };
}

export async function saveCorosConnection(
  db: SQLiteDatabase,
  conn: {
    userId: string;
    region: CorosRegion;
    email: string | null;
    nickname: string | null;
    connectedAt?: number;
  },
): Promise<void> {
  const before = await getCorosSettings(db);
  if (before.userId !== null && before.userId !== conn.userId) {
    await db.runAsync("DELETE FROM coros_upload WHERE status != 'manual'");
  }
  const connectedAt = conn.connectedAt ?? Math.floor(Date.now() / 1000);
  await setCloudState(db, {
    coros_connected_at: String(connectedAt),
    coros_user_id: conn.userId,
    coros_region: conn.region,
    coros_email: conn.email,
    coros_nickname: conn.nickname,
  });
}

export async function clearCorosConnection(db: SQLiteDatabase): Promise<void> {
  await setCloudState(db, {
    coros_connected_at: null,
    coros_user_id: null,
    coros_region: null,
    coros_email: null,
    coros_nickname: null,
  });
  await db.runAsync("DELETE FROM coros_upload WHERE status != 'manual'");
}

export function setCorosAutoUpload(db: SQLiteDatabase, on: boolean): Promise<void> {
  return setCloudState(db, { coros_auto_upload: on ? '1' : '0' });
}

const UPLOAD_COLUMNS = `workout_start AS workoutStart, status, import_id AS importId, md5, error, attempts, updated_at AS updatedAt`;

export async function getCorosUpload(db: Pick<SQLiteDatabase, 'getFirstAsync'>, workoutStart: number): Promise<CorosUploadRow | null> {
  return (
    (await db.getFirstAsync<CorosUploadRow>(
      `SELECT ${UPLOAD_COLUMNS} FROM coros_upload WHERE workout_start = ?`,
      workoutStart,
    )) ?? null
  );
}

export async function saveCorosUpload(
  db: SQLiteDatabase,
  row: Omit<CorosUploadRow, 'updatedAt'> & { updatedAt?: number },
): Promise<CorosUploadRow> {
  const updatedAt = row.updatedAt ?? Math.floor(Date.now() / 1000);
  await db.runAsync(
    `INSERT INTO coros_upload (workout_start, status, import_id, md5, error, attempts, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workout_start) DO UPDATE SET status = excluded.status, import_id = excluded.import_id,
       md5 = excluded.md5, error = excluded.error, attempts = excluded.attempts, updated_at = excluded.updated_at`,
    row.workoutStart,
    row.status,
    row.importId,
    row.md5,
    row.error,
    row.attempts,
    updatedAt,
  );
  return {
    workoutStart: row.workoutStart,
    status: row.status,
    importId: row.importId,
    md5: row.md5,
    error: row.error,
    attempts: row.attempts,
    updatedAt,
  };
}

export async function markCorosManualUpload(
  db: SQLiteDatabase,
  workoutStart: number,
  at: number = Math.floor(Date.now() / 1000),
): Promise<CorosUploadRow> {
  return saveCorosUpload(db, {
    workoutStart,
    status: 'manual',
    importId: null,
    md5: null,
    error: null,
    attempts: 0,
    updatedAt: at,
  });
}

export async function clearCorosManualUpload(db: SQLiteDatabase, workoutStart: number): Promise<void> {
  await db.runAsync("DELETE FROM coros_upload WHERE workout_start = ? AND status = 'manual'", workoutStart);
}

export interface CorosUploadSummary {
  lastDoneAt: number | null;
  done: number;
  failed: number;
}

/** Counts recent COROS uploads for the Sources & connections summary row. */
export async function corosUploadSummary(db: Pick<SQLiteDatabase, 'getFirstAsync'>, sinceSec: number): Promise<CorosUploadSummary> {
  const row = await db.getFirstAsync<{ lastDoneAt: number | null; done: number | null; failed: number | null }>(
    `SELECT MAX(CASE WHEN status IN ('done', 'manual') THEN updated_at END) AS lastDoneAt,
            SUM(CASE WHEN status IN ('done', 'manual') AND updated_at >= ? THEN 1 ELSE 0 END) AS done,
            SUM(CASE WHEN status = 'failed' AND updated_at >= ? THEN 1 ELSE 0 END) AS failed
     FROM coros_upload`,
    sinceSec,
    sinceSec,
  );
  return { lastDoneAt: row?.lastDoneAt ?? null, done: row?.done ?? 0, failed: row?.failed ?? 0 };
}

/** Complete watch workouts finished after `connectedAt` that have not reached COROS yet, oldest first. */
export function listCorosAutoUploadCandidates(
  db: Pick<SQLiteDatabase, 'getAllAsync'>,
  connectedAt: number,
): Promise<{ id: number; start: number }[]> {
  return db.getAllAsync<{ id: number; start: number }>(
    `SELECT w.id AS id, w.start AS start
     FROM workouts w LEFT JOIN coros_upload u ON u.workout_start = w.start
     WHERE w.complete != 0 AND w.imported = 0 AND w."end" > ?
       AND (u.workout_start IS NULL OR u.status = 'processing' OR (u.status = 'failed' AND u.attempts < ?))
     ORDER BY w.start`,
    connectedAt,
    MAX_COROS_AUTO_ATTEMPTS,
  );
}
