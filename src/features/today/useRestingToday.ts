import Storage from 'expo-sqlite/kv-store';
import { useMemo } from 'react';

import { bmrPerDay, restingSoFar, type RestingSource } from '@/features/today/restingEnergy';
import { HuaweiWear } from '@/wear';

const PERSON_CACHE_KEY = 'joyofit.ai.person';
const BMR_MAX_AGE_SEC = 14 * 86400;

function readCachedBmr(nowSec: number): number | null {
  try {
    const raw = Storage.getItemSync(PERSON_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: unknown; bmrKcal?: unknown } | null;
    if (!parsed || typeof parsed.at !== 'number' || parsed.at > nowSec || nowSec - parsed.at > BMR_MAX_AGE_SEC) return null;
    return typeof parsed.bmrKcal === 'number' ? parsed.bmrKcal : null;
  } catch {
    return null;
  }
}

/**
 * The resting energy burned so far today for the Today calories tile; null when there is no BMR (no cached JoyoRogo value and
 * no usable height, weight and birth year in Settings > Body profile). The BMR is read again once a minute, so a profile edited
 * in Settings shows on Today without a sync; `nowSec` moves the elapsed fraction.
 */
export function useRestingToday(dayStart: number | null, nowSec: number): { kcal: number; source: RestingSource } | null {
  const minute = Math.floor(nowSec / 60);
  const bmr = useMemo(
    () =>
      bmrPerDay({
        rogoBmr: readCachedBmr(nowSec),
        profile: HuaweiWear.getUserProfile(),
        nowYear: new Date(nowSec * 1000).getFullYear(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minute],
  );
  if (!bmr || dayStart === null) return null;
  return { kcal: restingSoFar(bmr.kcal, dayStart, nowSec), source: bmr.source };
}
