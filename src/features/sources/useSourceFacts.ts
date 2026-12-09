import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { isIos } from '@/components/IosUnavailable';
import { countWatchWorkoutsSince, listDailySteps, listSleepSince } from '@/db/queries';
import { stravaUploadSummary, type StravaUploadSummary } from '@/db/strava';
import { corosUploadSummary, type CorosUploadSummary } from '@/features/coros/store';
import { shownName } from '@/features/device/shownName';
import { useWatchPresence } from '@/features/device/useWatchPresence';
import { activeWatchName, watchDisplayName } from '@/features/device/watchName';
import { huaweiUploadSummary, type HuaweiUploadSummary } from '@/features/huaweihealth/store';
import { useNativeRefresh } from '@/features/settings/useNativeRefresh';
import { countNightsSince } from '@/features/today/nightHrv';
import { startOfLocalDay } from '@/features/today/stats';
import { dayBounds, dayStarts } from '@/features/trends/series';
import { useCoros } from '@/state/CorosProvider';
import { useHuaweiHealth } from '@/state/HuaweiHealthProvider';
import { useScale } from '@/state/ScaleProvider';
import { useStrava } from '@/state/StravaProvider';
import { useWatch } from '@/state/WatchProvider';
import { HuaweiWear, type HealthConnectStatus } from '@/wear';

import { parseExportCounts, type SourceFacts } from './model';
import { HEALTH_STORE } from './store';

const WEEK_DAYS = 7;
const HEALTH_TYPE_COUNT = isIos ? 8 : 9;

interface Week {
  stepDays: number;
  sleepNights: number;
  workouts: number;
  strava: StravaUploadSummary;
  coros: CorosUploadSummary;
  huawei: HuaweiUploadSummary;
}

export interface SourceFactsState {
  facts: SourceFacts | null;
  health: HealthConnectStatus | null;
}

/** Everything the Sources screen shows, read from on-device DB and providers. */
export function useSourceFacts(): SourceFactsState {
  const db = useSQLiteContext();
  const { dataVersion, lastSync, watches, device } = useWatch();
  const presence = useWatchPresence();
  const strava = useStrava();
  const coros = useCoros();
  const huawei = useHuaweiHealth();
  const scale = useScale();
  const [week, setWeek] = useState<Week | null>(null);
  const [health, setHealth] = useState<HealthConnectStatus | null>(null);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const now = Math.floor(Date.now() / 1000);
      const days = dayStarts(startOfLocalDay(now), WEEK_DAYS);
      const since = now - WEEK_DAYS * 86_400;
      Promise.all([
        listDailySteps(db, dayBounds(days)),
        listSleepSince(db, since),
        countWatchWorkoutsSince(db, since),
        stravaUploadSummary(db, since),
        corosUploadSummary(db, since),
        huaweiUploadSummary(db, since),
      ]).then(
        ([steps, sleep, workouts, summary, corosSummary, huaweiSummary]) => {
          if (cancelled) return;
          setNowSec(now);
          setWeek({
            stepDays: [...steps.values()].filter((v) => v > 0).length,
            sleepNights: countNightsSince(sleep, [], since),
            workouts,
            strava: summary,
            coros: corosSummary,
            huawei: huaweiSummary,
          });
        },
        () => undefined,
      );
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, dataVersion]),
  );

  const refreshHealth = useCallback(() => {
    HuaweiWear.getHealthConnectStatus().then(setHealth, () => undefined);
  }, []);
  useNativeRefresh(refreshHealth);

  const facts = useMemo<SourceFacts | null>(() => {
    if (!week || presence === null) return null;
    const primary = watches.find((w) => w.isPrimary) ?? watches[0];
    const weekAgoMs = (nowSec - WEEK_DAYS * 86_400) * 1000;
    const huaweiLastSyncSec =
      huawei.storedSync.lastSyncAt !== undefined
        ? Math.floor(huawei.storedSync.lastSyncAt / 1000)
        : (huawei.settings.lastSyncAt ?? week.huawei.lastDoneAt);
    return {
      nowSec,
      watch: {
        name: shownName(device ? activeWatchName(device, watches) : primary ? watchDisplayName({ name: primary.name, alias: primary.alias, model: primary.productModel }) : null),
        paired: presence === 'watch',
        lastSyncSec: lastSync,
        stepDays: week.stepDays,
        sleepNights: week.sleepNights,
        workouts: week.workouts,
      },
      health: {
        store: HEALTH_STORE,
        availability: health?.availability ?? null,
        enabled: health?.enabled ?? false,
        granted: health?.granted.length ?? 0,
        total: HEALTH_TYPE_COUNT,
        lastExportSec: health?.lastExportSec ?? null,
        lastError: health?.lastError ?? null,
        counts: parseExportCounts(health?.lastCounts ?? null),
      },
      strava: { connected: strava.settings.connectedAt !== null || strava.webConnectedAt !== null, lastUploadSec: week.strava.lastDoneAt, uploaded: week.strava.done, failed: week.strava.failed },
      coros: { connected: coros.connected, lastUploadSec: week.coros.lastDoneAt, uploaded: week.coros.done, failed: week.coros.failed },
      huawei: {
        connected: huawei.connected,
        account: huawei.session?.displayName ?? null,
        lastSyncSec: huaweiLastSyncSec,
        pulled: huawei.settings.lastPulledWorkouts,
        pushed: Math.max(week.huawei.done, huawei.settings.lastPushedWorkouts),
        failed: week.huawei.failed,
        lastError: huawei.error,
      },
      scale: {
        name: shownName(scale.scale ? (scale.scale.alias ?? scale.scale.name) : null),
        lastWeighMs: scale.weighIns[0]?.takenAt ?? null,
        weighIns: scale.weighIns.filter((w) => w.takenAt >= weekAgoMs).length,
        waiting: scale.rogoWaiting,
      },
    };
  }, [
    week,
    presence,
    watches,
    device,
    lastSync,
    health,
    strava.settings.connectedAt,
    strava.webConnectedAt,
    coros.connected,
    huawei.connected,
    huawei.session?.displayName,
    huawei.storedSync.lastSyncAt,
    huawei.settings.lastSyncAt,
    huawei.settings.lastPulledWorkouts,
    huawei.settings.lastPushedWorkouts,
    huawei.error,
    scale.scale,
    scale.weighIns,
    scale.rogoWaiting,
    nowSec,
  ]);

  return { facts, health };
}
