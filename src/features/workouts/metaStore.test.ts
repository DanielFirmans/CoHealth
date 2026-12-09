import { Database } from 'bun:sqlite';
import { describe, expect, it } from 'bun:test';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteWorkoutMeta,
  ensureWorkoutMetaSchema,
  getWorkoutMeta,
  isPresetTag,
  listWorkoutMeta,
  saveWorkoutMeta,
} from './metaStore';

async function open() {
  const raw = new Database(':memory:');
  const db = {
    execAsync: async (sql: string) => void raw.exec(sql),
    runAsync: async (sql: string, ...params: unknown[]) => raw.query(sql).run(...(params as never[])),
    getAllAsync: async (sql: string, ...params: unknown[]) => raw.query(sql).all(...(params as never[])),
    getFirstAsync: async (sql: string, ...params: unknown[]) => raw.query(sql).get(...(params as never[])),
  } as unknown as SQLiteDatabase;
  await ensureWorkoutMetaSchema(db);
  return { raw, db };
}

describe('workout metaStore', () => {
  it('saves, lists, updates and deletes custom title & tag', async () => {
    const { db } = await open();
    expect(await getWorkoutMeta(db, 1000)).toBeNull();

    const saved = await saveWorkoutMeta(db, 1000, { title: '  Morning Tempo  ', tag: 'workout' });
    expect(saved).not.toBeNull();
    expect(saved?.title).toBe('Morning Tempo');
    expect(saved?.tag).toBe('workout');

    const loaded = await getWorkoutMeta(db, 1000);
    expect(loaded?.title).toBe('Morning Tempo');
    expect(loaded?.tag).toBe('workout');

    const map = await listWorkoutMeta(db);
    expect(map.size).toBe(1);
    expect(map.get(1000)?.tag).toBe('workout');

    // Partial patch keeps untouched field
    const patched = await saveWorkoutMeta(db, 1000, { tag: 'race' });
    expect(patched?.title).toBe('Morning Tempo');
    expect(patched?.tag).toBe('race');

    // Clearing both removes row
    const cleared = await saveWorkoutMeta(db, 1000, { title: '   ', tag: '' });
    expect(cleared).toBeNull();
    expect(await getWorkoutMeta(db, 1000)).toBeNull();
    expect((await listWorkoutMeta(db)).size).toBe(0);

    // Explicit delete handles missing row safely
    await deleteWorkoutMeta(db, 9999);
  });

  it('distinguishes built-in presets from custom tags', () => {
    expect(isPresetTag('race')).toBe(true);
    expect(isPresetTag('long_run')).toBe(true);
    expect(isPresetTag('Marathon Prep')).toBe(false);
  });
});
