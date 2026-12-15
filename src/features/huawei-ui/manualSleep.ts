import type { SQLiteDatabase } from 'expo-sqlite';

/** Builds Unix second bounds for a manual sleep session ending on `wakeDate`. */
export function buildManualSleepSpan(options: {
  wakeDate: Date;
  bedHour: number;
  bedMinute: number;
  wakeHour: number;
  wakeMinute: number;
}): { startSec: number; endSec: number; durationMin: number } | null {
  const { wakeDate, bedHour, bedMinute, wakeHour, wakeMinute } = options;
  if (
    !Number.isInteger(bedHour) ||
    bedHour < 0 ||
    bedHour > 23 ||
    !Number.isInteger(bedMinute) ||
    bedMinute < 0 ||
    bedMinute > 59 ||
    !Number.isInteger(wakeHour) ||
    wakeHour < 0 ||
    wakeHour > 23 ||
    !Number.isInteger(wakeMinute) ||
    wakeMinute < 0 ||
    wakeMinute > 59
  ) {
    return null;
  }

  const end = new Date(wakeDate.getFullYear(), wakeDate.getMonth(), wakeDate.getDate(), wakeHour, wakeMinute, 0, 0);
  const start = new Date(wakeDate.getFullYear(), wakeDate.getMonth(), wakeDate.getDate(), bedHour, bedMinute, 0, 0);
  // If bedtime clock >= wake clock (e.g. 23:00 -> 06:30), bedtime was the previous calendar day.
  if (start.getTime() >= end.getTime()) {
    start.setDate(start.getDate() - 1);
  }
  const durationMin = Math.round((end.getTime() - start.getTime()) / 60_000);
  if (durationMin < 15 || durationMin > 20 * 60) return null;

  return {
    startSec: Math.floor(start.getTime() / 1000),
    endSec: Math.floor(end.getTime() / 1000),
    durationMin,
  };
}

/** Inserts a manual sleep segment (`imported = 1`, `type = 3`, `stage = 'light'`) into `sleep_segments`. */
export async function insertManualSleep(
  db: Pick<SQLiteDatabase, 'runAsync'>,
  startSec: number,
  endSec: number,
): Promise<void> {
  if (endSec <= startSec) throw new RangeError('Sleep end must be after sleep start');
  await db.runAsync(
    `INSERT OR REPLACE INTO sleep_segments (start, end, type, stage, imported, device)
     VALUES (?, ?, 3, 'light', 1, NULL)`,
    startSec,
    endSec,
  );
}
