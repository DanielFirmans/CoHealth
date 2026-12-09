import type { SQLiteDatabase } from 'expo-sqlite';

export const WORKOUT_TAG_PRESETS = ['race', 'long_run', 'workout', 'easy', 'trail', 'recovery', 'commute'] as const;
export type WorkoutTagPreset = (typeof WORKOUT_TAG_PRESETS)[number];

export interface WorkoutMeta {
  workoutStart: number;
  title: string | null;
  tag: string | null;
  updatedAt: number;
}

const SCHEMA = `CREATE TABLE IF NOT EXISTS workout_meta (
  workout_start INTEGER PRIMARY KEY NOT NULL,
  title TEXT,
  tag TEXT,
  updated_at INTEGER NOT NULL
)`;

/** Creates the local workout metadata table when absent. */
export async function ensureWorkoutMetaSchema(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(SCHEMA);
}

/** True when `tag` matches one of the built-in Strava-style tag presets. */
export function isPresetTag(tag: string): tag is WorkoutTagPreset {
  return (WORKOUT_TAG_PRESETS as readonly string[]).includes(tag);
}

function normalizeText(value: string | null | undefined, maxLength: number): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trimEnd() : trimmed;
}

interface MetaRow {
  workoutStart: number;
  title: string | null;
  tag: string | null;
  updatedAt: number;
}

/** Reads custom workout name and tag for a single workout start epoch (seconds). */
export async function getWorkoutMeta(db: SQLiteDatabase, workoutStart: number): Promise<WorkoutMeta | null> {
  try {
    const row = await db.getFirstAsync<MetaRow>(
      `SELECT workout_start AS workoutStart, title, tag, updated_at AS updatedAt
         FROM workout_meta
        WHERE workout_start = ?`,
      workoutStart,
    );
    return row ?? null;
  } catch {
    return null;
  }
}

/** Reads all saved workout metadata keyed by `workoutStart` (seconds). */
export async function listWorkoutMeta(db: SQLiteDatabase): Promise<Map<number, WorkoutMeta>> {
  const map = new Map<number, WorkoutMeta>();
  try {
    const rows = await db.getAllAsync<MetaRow>(
      `SELECT workout_start AS workoutStart, title, tag, updated_at AS updatedAt
         FROM workout_meta`,
    );
    for (const row of rows) map.set(row.workoutStart, row);
  } catch {
    // Table may not exist on a fresh database before schema init finishes.
  }
  return map;
}

/** Persists custom workout name and/or tag; deletes the row when both become empty. */
export async function saveWorkoutMeta(
  db: SQLiteDatabase,
  workoutStart: number,
  patch: { title?: string | null; tag?: string | null },
): Promise<WorkoutMeta | null> {
  await ensureWorkoutMetaSchema(db);
  const current = await getWorkoutMeta(db, workoutStart);
  const nextTitle = patch.title !== undefined ? normalizeText(patch.title, 80) : (current?.title ?? null);
  const nextTag = patch.tag !== undefined ? normalizeText(patch.tag, 40) : (current?.tag ?? null);
  if (nextTitle === null && nextTag === null) {
    await deleteWorkoutMeta(db, workoutStart);
    return null;
  }
  const updatedAt = Date.now();
  await db.runAsync(
    `INSERT OR REPLACE INTO workout_meta (workout_start, title, tag, updated_at)
     VALUES (?, ?, ?, ?)`,
    workoutStart,
    nextTitle,
    nextTag,
    updatedAt,
  );
  return { workoutStart, title: nextTitle, tag: nextTag, updatedAt };
}

/** Removes any custom name and tag saved for a workout. */
export async function deleteWorkoutMeta(db: SQLiteDatabase, workoutStart: number): Promise<void> {
  await db.runAsync(`DELETE FROM workout_meta WHERE workout_start = ?`, workoutStart);
}
