import { Directory, File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getWorkout } from '@/db/queries';
import { errorMessage } from '@/format';
import { t } from '@/i18n';
import { pushLog } from '@/state/logStore';
import { fitFileName } from '@/features/strava/activityFile';
import { buildWorkoutFit } from '@/features/strava/workoutFit';

import {
  CorosAuthError,
  CorosStsError,
  getCorosImportList,
  redactToken,
  uploadFitToCoros,
} from './client';
import { toCorosTimezone } from './constants';
import {
  getCorosSettings,
  getCorosUpload,
  listCorosAutoUploadCandidates,
  saveCorosUpload,
  type CorosUploadRow,
} from './store';
import { getCorosAccessToken } from './tokenVault';

export interface WrittenCorosFile {
  uri: string;
  name: string;
  bytes: Uint8Array;
  workoutStart: number;
}

const log = (message: string, direction: 'info' | 'error' = 'info') =>
  pushLog({ ts: Date.now(), direction, serviceId: null, commandId: null, hex: null, message: `coros: ${message}` });

/** Writes `joyofit-<start>.fit` to a dedicated cache folder for manual upload on COROS Training Hub. */
export async function writeCorosManualFile(db: SQLiteDatabase, workoutId: number): Promise<WrittenCorosFile> {
  const found = await getWorkout(db, workoutId);
  if (!found) throw new Error(t('common:errors.workoutGone'));
  if (!found.workout.complete) throw new Error(t('sharing:coros.downloading'));
  const { fit } = await buildWorkoutFit(db, found.workout, found.summaryJson);
  const name = fitFileName(found.workout.start);
  const folder = new Directory(Paths.cache, 'coros-upload');
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, name);
  file.create({ overwrite: true });
  file.write(fit.bytes);
  return { uri: file.uri, name, bytes: fit.bytes, workoutStart: found.workout.start };
}

const inFlight = new Map<number, Promise<CorosUploadRow>>();

/** Sends one workout directly to COROS Training Hub (or checks an in-progress import) and saves the result in `coros_upload`. */
export function sendWorkoutToCoros(db: SQLiteDatabase, workoutId: number): Promise<CorosUploadRow> {
  const running = inFlight.get(workoutId);
  if (running) return running;
  const run = doSendWorkout(db, workoutId).finally(() => inFlight.delete(workoutId));
  inFlight.set(workoutId, run);
  return run;
}

async function doSendWorkout(db: SQLiteDatabase, workoutId: number): Promise<CorosUploadRow> {
  const [settings, accessToken] = await Promise.all([getCorosSettings(db), getCorosAccessToken()]);
  if (settings.connectedAt === null || !settings.userId || !accessToken) {
    throw new CorosAuthError(t('sharing:coros.notConnected'));
  }

  const found = await getWorkout(db, workoutId);
  if (!found) throw new Error(t('common:errors.workoutGone'));
  const { workout, summaryJson } = found;
  if (!workout.complete) throw new Error(t('sharing:coros.downloading'));

  const previous = await getCorosUpload(db, workout.start);
  if (previous?.status === 'done') return previous;

  const attempts = (previous?.attempts ?? 0) + 1;
  const base = { workoutStart: workout.start, attempts };

  try {
    if (previous?.status === 'processing' && (previous.importId || previous.md5)) {
      const jobs = await getCorosImportList({ accessToken, region: settings.region, size: 20 });
      const match = jobs.find(
        (job) =>
          (previous.importId !== null && String(job.idString ?? job.id ?? '') === previous.importId) ||
          (previous.md5 !== null && (job as { md5?: string }).md5 === previous.md5),
      );
      if (match) {
        const importId = String(match.idString ?? match.id ?? previous.importId ?? '');
        if (match.status === 2) {
          log(`workout ${workout.start} settled on COROS (import ${importId})`);
          return await saveCorosUpload(db, {
            ...base,
            status: 'done',
            importId: importId || null,
            md5: previous.md5,
            error: null,
          });
        }
        if ((match.errorSize ?? 0) > 0) {
          const err = t('sharing:coros.importRejected');
          return await saveCorosUpload(db, {
            ...base,
            status: 'failed',
            importId: importId || null,
            md5: previous.md5,
            error: err,
          });
        }
        return await saveCorosUpload(db, {
          ...base,
          status: 'processing',
          importId: importId || null,
          md5: previous.md5,
          error: null,
        });
      }
    }

    const { fit } = await buildWorkoutFit(db, workout, summaryJson);
    const filename = fitFileName(workout.start);
    const timezone = toCorosTimezone(new Date(workout.start * 1000));
    const result = await uploadFitToCoros({
      accessToken,
      userId: settings.userId,
      region: settings.region,
      fitBytes: fit.bytes,
      filename,
      timezone,
    });

    log(`workout ${workout.start} uploaded to COROS (status=${result.status})`);
    return await saveCorosUpload(db, {
      ...base,
      status: result.done ? 'done' : 'processing',
      importId: result.importId || null,
      md5: result.md5,
      error: null,
    });
  } catch (error) {
    if (error instanceof CorosAuthError) {
      log(`auth expired while uploading workout ${workout.start}`, 'error');
      throw error;
    }
    if (error instanceof CorosStsError) {
      const msg = t('sharing:coros.stsFailed');
      log(`STS failed for workout ${workout.start}: ${error.message}`, 'error');
      await saveCorosUpload(db, {
        ...base,
        status: 'failed',
        importId: null,
        md5: null,
        error: msg,
      });
      throw new CorosStsError(msg, error.code);
    }
    const safeMsg = redactToken(errorMessage(error), accessToken);
    log(`upload of workout ${workout.start} failed: ${safeMsg}`, 'error');
    return saveCorosUpload(db, {
      ...base,
      status: 'failed',
      importId: null,
      md5: null,
      error: safeMsg,
    });
  }
}

let autoRunning: Promise<number> | null = null;

/** Automatically uploads complete watch workouts finished after connecting when auto-upload is enabled. */
export function autoUploadNewWorkoutsToCoros(
  db: SQLiteDatabase,
  options?: { onAuthExpired?: () => void },
): Promise<number> {
  autoRunning ??= (async () => {
    const [settings, accessToken] = await Promise.all([getCorosSettings(db), getCorosAccessToken()]);
    if (settings.connectedAt === null || !settings.autoUpload || !settings.userId || !accessToken) return 0;
    let settled = 0;
    for (const candidate of await listCorosAutoUploadCandidates(db, settings.connectedAt)) {
      try {
        const row = await sendWorkoutToCoros(db, candidate.id);
        if (row.status === 'done') settled += 1;
      } catch (error) {
        log(`automatic upload stopped: ${redactToken(errorMessage(error), accessToken)}`, 'error');
        if (error instanceof CorosAuthError) {
          options?.onAuthExpired?.();
          break;
        }
        if (error instanceof CorosStsError) break;
      }
    }
    return settled;
  })().finally(() => {
    autoRunning = null;
  });
  return autoRunning;
}
