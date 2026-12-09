/**
 * Pushes local workouts and watch step samples to Huawei Health Kit Cloud API v2 without ever re-uploading
 * records that originated from Huawei Health (`huawei-health-kit` / `huawei-export`).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { getWorkout, listWorkoutPoints, type WorkoutPointRow, type WorkoutRow } from '@/db/queries';
import { errorMessage } from '@/format';

import type {
  HealthKitClient,
  HkActivityRecordWrite,
  HkDataCollectorRequest,
} from './api';
import { HEALTH_KIT_SOURCE, HK, type HkSamplePoint, type HkSampleSet } from './mapping';
import { activityTypeOfSport } from './sports';
import {
  getHuaweiUpload,
  getStepsPushedUntil,
  listHuaweiPushCandidates,
  saveHuaweiUpload,
  setStepsPushedUntil,
  type HuaweiUploadRow,
} from './store';
import { timeZoneOf } from './sync';

export const WRITE_SCOPE = {
  activityRecord: 'https://www.huawei.com/healthkit/activityrecord.write',
  activity: 'https://www.huawei.com/healthkit/activity.write',
  location: 'https://www.huawei.com/healthkit/location.write',
  steps: 'https://www.huawei.com/healthkit/step.write',
} as const;

const APP_PACKAGE = 'com.cowei.app';
const APP_NAME = 'CoHealth';
const STEP_BATCH_SIZE = 500;
const SEVEN_DAYS_SEC = 7 * 86_400;

export function hasWriteScope(scope: readonly string[], needed: string): boolean {
  // Manual Access Token connections do not always report OAuth scope strings locally; let Huawei enforce permissions.
  return scope.length === 0 || scope.includes(needed);
}

/** True when this local workout originated from Huawei Health (Cloud API sync or ZIP export). */
export function isHuaweiOriginSource(imported: boolean, source: unknown): boolean {
  if (!imported || typeof source !== 'string') return false;
  return source === HEALTH_KIT_SOURCE || source === 'huawei-export';
}

/** True when this local workout originated from Huawei Health (Cloud API sync or ZIP export). */
export function isHuaweiOriginWorkout(workout: Pick<WorkoutRow, 'imported'>, summaryJson: string): boolean {
  if (!workout.imported) return false;
  try {
    const parsed = JSON.parse(summaryJson) as { source?: unknown } | null;
    return isHuaweiOriginSource(workout.imported, parsed?.source);
  } catch {
    return false;
  }
}

export interface CollectorIds {
  heartRate?: string;
  location?: string;
  speed?: string;
  cadence?: string;
  altitude?: string;
}

function collectorDefinition(kind: keyof CollectorIds | 'steps'): HkDataCollectorRequest {
  const base = {
    collectorType: 'raw' as const,
    appInfo: { appPackageName: APP_PACKAGE, appName: APP_NAME },
    deviceInfo: {
      devType: 'Phone',
      manufacturer: APP_NAME,
      modelNum: 'CoHealth',
      uniqueId: 'cohealth-local',
    },
  };
  switch (kind) {
    case 'heartRate':
      return {
        ...base,
        collectorName: 'CoHealth Workout Heart Rate',
        collectorDataType: { name: HK.heartRate, field: [{ name: 'bpm', format: 'float' }] },
      };
    case 'location':
      return {
        ...base,
        collectorName: 'CoHealth Workout Location',
        collectorDataType: {
          name: HK.location,
          field: [
            { name: 'latitude', format: 'float' },
            { name: 'longitude', format: 'float' },
            { name: 'coordinate', format: 'integer' },
          ],
        },
      };
    case 'speed':
      return {
        ...base,
        collectorName: 'CoHealth Workout Speed',
        collectorDataType: { name: HK.speed, field: [{ name: 'speed', format: 'float' }] },
      };
    case 'cadence':
      return {
        ...base,
        collectorName: 'CoHealth Workout Cadence',
        collectorDataType: { name: HK.cadence, field: [{ name: 'step_rate', format: 'integer' }] },
      };
    case 'altitude':
      return {
        ...base,
        collectorName: 'CoHealth Workout Altitude',
        collectorDataType: { name: HK.altitude, field: [{ name: 'altitude', format: 'float' }] },
      };
    case 'steps':
      return {
        ...base,
        collectorName: 'CoHealth Steps Delta',
        collectorDataType: { name: HK.stepsDelta, field: [{ name: 'steps_delta', format: 'integer' }] },
      };
  }
}

const collectorCache = new WeakMap<object, Map<string, string>>();

async function resolveCollectorId(
  client: Pick<HealthKitClient, 'createDataCollector'>,
  kind: keyof CollectorIds | 'steps',
): Promise<string> {
  let cache = collectorCache.get(client);
  if (!cache) {
    cache = new Map();
    collectorCache.set(client, cache);
  }
  const existing = cache.get(kind);
  if (existing) return existing;
  const created = await client.createDataCollector(collectorDefinition(kind));
  cache.set(kind, created.id);
  return created.id;
}

/** Converts one local workout and its points into Huawei Health Kit v2 `ActivityRecord` JSON. */
export function workoutToHuaweiPayload(
  workout: WorkoutRow,
  points: readonly WorkoutPointRow[],
  utcOffsetMinutes: number,
  scope: readonly string[],
  collectors: CollectorIds = {},
): HkActivityRecordWrite {
  const startMs = workout.start * 1000;
  const endSec = Math.max(workout.end, workout.start + Math.max(1, workout.duration));
  const endMs = endSec * 1000;
  const startNs = workout.start * 1_000_000_000;
  const endNs = endSec * 1_000_000_000;

  const dataSummary: HkSamplePoint[] = [];
  if (workout.distance > 0) {
    dataSummary.push({
      startTime: startNs,
      endTime: endNs,
      dataTypeName: HK.distanceTotal,
      value: [{ fieldName: 'distance', floatValue: workout.distance }],
    });
  }
  if (workout.calories > 0) {
    dataSummary.push({
      startTime: startNs,
      endTime: endNs,
      dataTypeName: HK.caloriesTotal,
      value: [{ fieldName: 'calories_total', floatValue: workout.calories }],
    });
  }
  if (workout.steps > 0) {
    dataSummary.push({
      startTime: startNs,
      endTime: endNs,
      dataTypeName: HK.stepsTotal,
      value: [{ fieldName: 'steps', integerValue: Math.round(workout.steps) }],
    });
  }
  if (workout.avgHr && workout.avgHr > 0) {
    const hrValues = [{ fieldName: 'avg', floatValue: workout.avgHr }];
    if (workout.maxHr && workout.maxHr > 0) {
      hrValues.push({ fieldName: 'max', floatValue: workout.maxHr });
    }
    dataSummary.push({
      startTime: startNs,
      endTime: endNs,
      dataTypeName: HK.heartRateStats,
      value: hrValues,
    });
  }

  const details: HkSampleSet[] = [];
  const allowActivity = hasWriteScope(scope, WRITE_SCOPE.activity);
  const allowLocation = hasWriteScope(scope, WRITE_SCOPE.location);

  if (allowActivity) {
    const hrPts: HkSamplePoint[] = [];
    const speedPts: HkSamplePoint[] = [];
    const cadencePts: HkSamplePoint[] = [];
    const altPts: HkSamplePoint[] = [];
    for (const p of points) {
      const tsNs = p.ts * 1_000_000_000;
      if (p.hr !== null && p.hr >= 1 && p.hr <= 254) {
        hrPts.push({ startTime: tsNs, endTime: tsNs, dataTypeName: HK.heartRate, value: [{ fieldName: 'bpm', floatValue: p.hr }] });
      }
      if (p.speed !== null && p.speed >= 0) {
        speedPts.push({ startTime: tsNs, endTime: tsNs, dataTypeName: HK.speed, value: [{ fieldName: 'speed', floatValue: p.speed }] });
      }
      if (p.cadence !== null && p.cadence > 0) {
        cadencePts.push({ startTime: tsNs, endTime: tsNs, dataTypeName: HK.cadence, value: [{ fieldName: 'step_rate', integerValue: Math.round(p.cadence) }] });
      }
      if (p.alt !== null) {
        altPts.push({ startTime: tsNs, endTime: tsNs, dataTypeName: HK.altitude, value: [{ fieldName: 'altitude', floatValue: p.alt }] });
      }
    }
    if (hrPts.length > 0 && collectors.heartRate) details.push({ dataCollectorId: collectors.heartRate, samplePoints: hrPts });
    if (speedPts.length > 0 && collectors.speed) details.push({ dataCollectorId: collectors.speed, samplePoints: speedPts });
    if (cadencePts.length > 0 && collectors.cadence) details.push({ dataCollectorId: collectors.cadence, samplePoints: cadencePts });
    if (altPts.length > 0 && collectors.altitude) details.push({ dataCollectorId: collectors.altitude, samplePoints: altPts });
  }

  if (allowLocation && collectors.location) {
    const locPts: HkSamplePoint[] = [];
    for (const p of points) {
      if (
        p.lat !== null &&
        p.lon !== null &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lon) <= 180 &&
        !(p.lat === 0 && p.lon === 0)
      ) {
        const tsNs = p.ts * 1_000_000_000;
        locPts.push({
          startTime: tsNs,
          endTime: tsNs,
          dataTypeName: HK.location,
          value: [
            { fieldName: 'latitude', floatValue: p.lat },
            { fieldName: 'longitude', floatValue: p.lon },
            { fieldName: 'coordinate', integerValue: 1 },
          ],
        });
      }
    }
    if (locPts.length > 0) details.push({ dataCollectorId: collectors.location, samplePoints: locPts });
  }

  return {
    id: `cohealth-${workout.start}`,
    name: workout.sportName,
    startTime: startMs,
    endTime: endMs,
    timeZone: timeZoneOf(utcOffsetMinutes),
    activityType: activityTypeOfSport(workout.sportType),
    activeTime: Math.max(1, workout.duration) * 1000,
    ...(dataSummary.length > 0 ? { activitySummary: { dataSummary } } : {}),
    ...(details.length > 0 ? { details } : {}),
  };
}

export async function pushWorkoutToHuawei(
  db: SQLiteDatabase,
  client: Pick<HealthKitClient, 'createDataCollector' | 'upsertActivityRecord'>,
  workoutId: number,
  scope: readonly string[],
  utcOffsetMinutes: number,
): Promise<HuaweiUploadRow> {
  const found = await getWorkout(db, workoutId);
  if (!found) throw new Error('Workout not found');
  const { workout, summaryJson } = found;
  if (!workout.complete) throw new Error('Workout still downloading');
  if (isHuaweiOriginWorkout(workout, summaryJson)) {
    return await saveHuaweiUpload(db, {
      workoutStart: workout.start,
      status: 'done',
      recordId: `huawei-origin-${workout.start}`,
      error: null,
      attempts: 0,
    });
  }
  if (!hasWriteScope(scope, WRITE_SCOPE.activityRecord)) {
    throw new Error('Missing Huawei activityrecord.write permission');
  }

  const prev = await getHuaweiUpload(db, workout.start);
  const attempts = (prev?.attempts ?? 0) + 1;

  try {
    const points = await listWorkoutPoints(db, workout.id);
    const collectors: CollectorIds = {};
    const allowActivity = hasWriteScope(scope, WRITE_SCOPE.activity);
    const allowLocation = hasWriteScope(scope, WRITE_SCOPE.location);

    const resolveOptional = async (kind: keyof CollectorIds, needed: boolean) => {
      if (!needed) return;
      try {
        collectors[kind] = await resolveCollectorId(client, kind);
      } catch {
        // Optional detail collector creation is best-effort so the summary record can still upload.
      }
    };

    await Promise.all([
      resolveOptional('heartRate', allowActivity && points.some((p) => p.hr !== null && p.hr >= 1 && p.hr <= 254)),
      resolveOptional('speed', allowActivity && points.some((p) => p.speed !== null && p.speed >= 0)),
      resolveOptional('cadence', allowActivity && points.some((p) => p.cadence !== null && p.cadence > 0)),
      resolveOptional('altitude', allowActivity && points.some((p) => p.alt !== null)),
      resolveOptional('location', allowLocation && points.some((p) => p.lat !== null && p.lon !== null)),
    ]);

    const payload = workoutToHuaweiPayload(workout, points, utcOffsetMinutes, scope, collectors);
    await client.upsertActivityRecord([payload]);

    return await saveHuaweiUpload(db, {
      workoutStart: workout.start,
      status: 'done',
      recordId: payload.id,
      error: null,
      attempts,
    });
  } catch (e) {
    const msg = errorMessage(e);
    await saveHuaweiUpload(db, {
      workoutStart: workout.start,
      status: 'failed',
      recordId: null,
      error: msg,
      attempts,
    });
    throw e;
  }
}

export async function pushPendingWorkoutsToHuawei(
  db: SQLiteDatabase,
  client: Pick<HealthKitClient, 'createDataCollector' | 'upsertActivityRecord'>,
  scope: readonly string[],
  utcOffsetMinutes: number,
): Promise<{ pushed: number; failed: number }> {
  if (!hasWriteScope(scope, WRITE_SCOPE.activityRecord)) {
    return { pushed: 0, failed: 0 };
  }
  const candidates = await listHuaweiPushCandidates(db, 0, 20);
  let pushed = 0;
  let failed = 0;
  for (const c of candidates) {
    if (isHuaweiOriginWorkout({ imported: c.imported !== 0 }, c.summaryJson)) continue;
    try {
      await pushWorkoutToHuawei(db, client, c.id, scope, utcOffsetMinutes);
      pushed += 1;
    } catch {
      failed += 1;
    }
  }
  return { pushed, failed };
}

export async function pushStepsToHuawei(
  db: SQLiteDatabase,
  client: Pick<HealthKitClient, 'createDataCollector' | 'upsertSampleSet'>,
  scope: readonly string[],
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<number> {
  if (!hasWriteScope(scope, WRITE_SCOPE.steps)) return 0;
  const storedUntil = await getStepsPushedUntil(db);
  const sinceSec = storedUntil !== null ? Math.max(0, storedUntil - 600) : Math.max(0, nowSec - SEVEN_DAYS_SEC);
  const rows = await db.getAllAsync<{ timestamp: number; steps: number }>(
    'SELECT timestamp, steps FROM step_samples WHERE timestamp >= ? AND timestamp <= ? AND imported = 0 AND steps > 0 ORDER BY timestamp',
    sinceSec,
    nowSec,
  );
  if (rows.length === 0) return 0;

  const collectorId = await resolveCollectorId(client, 'steps');
  let pushed = 0;
  let maxTs = sinceSec;
  for (let i = 0; i < rows.length; i += STEP_BATCH_SIZE) {
    const batch = rows.slice(i, i + STEP_BATCH_SIZE);
    const startNs = batch[0]!.timestamp * 1_000_000_000;
    const lastTs = batch[batch.length - 1]!.timestamp;
    const endNs = (lastTs + 60) * 1_000_000_000;
    const samplePoints: HkSamplePoint[] = batch.map((r) => ({
      startTime: r.timestamp * 1_000_000_000,
      endTime: (r.timestamp + 60) * 1_000_000_000,
      dataTypeName: HK.stepsDelta,
      value: [{ fieldName: 'steps_delta', integerValue: Math.round(r.steps) }],
    }));
    await client.upsertSampleSet(collectorId, startNs, endNs, {
      dataCollectorId: collectorId,
      startTime: startNs,
      endTime: endNs,
      samplePoints,
    });
    pushed += batch.length;
    if (lastTs > maxTs) maxTs = lastTs;
  }
  await setStepsPushedUntil(db, maxTs);
  return pushed;
}
