import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isIos } from '@/components/IosUnavailable';
import { errorMessage } from '@/format';
import { t } from '@/i18n';
import { useWatch } from '@/state/WatchProvider';

import {
  connectHuaweiManualToken,
  connectHuaweiOAuth,
  disconnectHuaweiHealth,
  getFreshHuaweiToken,
  getStoredSync,
  HuaweiHealthNotConnectedError,
  HuaweiOAuthCancelledError,
  HuaweiOAuthFailedError,
  makeHuaweiClient,
  pushSingleWorkoutToHuawei,
  runTwoWayHuaweiSync,
  type StoredSync,
  type TwoWaySyncResult,
} from '@/features/huaweihealth/native';
import { pushPendingWorkoutsToHuawei, pushStepsToHuawei } from '@/features/huaweihealth/push';
import {
  getHuaweiHealthSettings,
  saveHuaweiSyncCounters,
  setHuaweiHealthAutoSync,
  setHuaweiHealthPushSteps,
  type HuaweiHealthSettings,
  type HuaweiUploadRow,
} from '@/features/huaweihealth/store';
import {
  DEFAULT_HUAWEI_REDIRECT_URI,
  getHuaweiCredentials,
  getHuaweiSession,
  setHuaweiCredentials,
  type HuaweiCredentials,
  type HuaweiSession,
} from '@/features/huaweihealth/tokenVault';

const AUTO_SYNC_DEBOUNCE_MS = 3_000;

export interface HuaweiHealthContextValue {
  session: HuaweiSession | null;
  credentials: HuaweiCredentials;
  settings: HuaweiHealthSettings;
  storedSync: StoredSync;
  connected: boolean;
  busy: boolean;
  syncing: boolean;
  progress: number;
  error: string | null;
  lastResult: TwoWaySyncResult | null;
  saveCredentials: (creds: HuaweiCredentials) => Promise<void>;
  connectOAuth: (creds: HuaweiCredentials) => Promise<boolean>;
  connectManualToken: (input: { accessToken: string; clientId?: string; displayName?: string }) => Promise<boolean>;
  disconnect: () => Promise<void>;
  syncNow: () => Promise<TwoWaySyncResult | null>;
  cancelSync: () => void;
  pushWorkout: (workoutId: number) => Promise<HuaweiUploadRow>;
  setAutoSync: (on: boolean) => Promise<void>;
  setPushSteps: (on: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

const EMPTY_CREDS: HuaweiCredentials = {
  clientId: '',
  clientSecret: '',
  redirectUri: DEFAULT_HUAWEI_REDIRECT_URI,
};

const EMPTY_SETTINGS: HuaweiHealthSettings = {
  autoSync: true,
  pushSteps: true,
  lastSyncAt: null,
  lastPulledWorkouts: 0,
  lastPushedWorkouts: 0,
  lastPushedSteps: 0,
};

const HuaweiHealthContext = createContext<HuaweiHealthContextValue | null>(null);

export function useHuaweiHealth(): HuaweiHealthContextValue {
  const value = useContext(HuaweiHealthContext);
  if (!value) throw new Error('useHuaweiHealth must be used inside HuaweiHealthProvider');
  return value;
}

/** Manages optional direct HUAWEI ID OAuth/Token connection and two-way Health Kit sync. */
export function HuaweiHealthProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { dataVersion } = useWatch();

  const [session, setSession] = useState<HuaweiSession | null>(null);
  const [credentials, setCredentials] = useState<HuaweiCredentials>(EMPTY_CREDS);
  const [settings, setSettings] = useState<HuaweiHealthSettings>(EMPTY_SETTINGS);
  const [storedSync, setStoredSync] = useState<StoredSync>(() => getStoredSync());
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<TwoWaySyncResult | null>(null);
  const [foreground, setForeground] = useState(0);

  const cancelledRef = useRef(false);
  const pushInFlightRef = useRef(false);

  const reload = useCallback(async () => {
    const [sess, creds, storedSettings] = await Promise.all([
      getHuaweiSession(),
      getHuaweiCredentials(),
      getHuaweiHealthSettings(db),
    ]);
    setSession(sess);
    setCredentials(creds);
    setSettings(storedSettings);
    setStoredSync(getStoredSync());
  }, [db]);

  useEffect(() => {
    let live = true;
    (async () => {
      const [sess, creds, storedSettings] = await Promise.all([
        getHuaweiSession(),
        getHuaweiCredentials(),
        getHuaweiHealthSettings(db),
      ]);
      if (!live) return;
      setSession(sess);
      setCredentials(creds);
      setSettings(storedSettings);
      setStoredSync(getStoredSync());
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [db]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForeground((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const connected = session !== null;

  // Auto-push newly synced watch workouts/steps in background when connected & autoSync enabled.
  useEffect(() => {
    if (!connected || !settings.autoSync || syncing || busy) return;
    const timer = setTimeout(() => {
      if (isIos && AppState.currentState !== 'active') return;
      if (pushInFlightRef.current) return;
      pushInFlightRef.current = true;
      (async () => {
        try {
          const tokenInfo = await getFreshHuaweiToken();
          const client = makeHuaweiClient();
          const utcOffsetMinutes = -new Date().getTimezoneOffset();
          const res = await pushPendingWorkoutsToHuawei(db, client, tokenInfo.scope, utcOffsetMinutes);
          const stepsPushed = settings.pushSteps ? await pushStepsToHuawei(db, client, tokenInfo.scope) : 0;
          if (res.pushed > 0 || stepsPushed > 0) {
            await saveHuaweiSyncCounters(db, {
              lastSyncAt: Math.floor(Date.now() / 1000),
              pulledWorkouts: settings.lastPulledWorkouts,
              pushedWorkouts: res.pushed,
              pushedSteps: stepsPushed,
            });
          }
          await reload();
        } catch {
          // Background push failures are visible on workout cards or manual sync.
        } finally {
          pushInFlightRef.current = false;
        }
      })();
    }, AUTO_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [
    db,
    connected,
    settings.autoSync,
    settings.pushSteps,
    settings.lastPulledWorkouts,
    syncing,
    busy,
    dataVersion,
    foreground,
    reload,
  ]);

  const saveCredentials = useCallback(
    async (creds: HuaweiCredentials) => {
      await setHuaweiCredentials(creds);
      await reload();
    },
    [reload],
  );

  const connectOAuth = useCallback(
    async (creds: HuaweiCredentials): Promise<boolean> => {
      setError(null);
      setBusy(true);
      try {
        await connectHuaweiOAuth(creds);
        await reload();
        return true;
      } catch (e) {
        if (e instanceof HuaweiOAuthCancelledError) {
          return false;
        }
        if (e instanceof HuaweiOAuthFailedError) {
          const reason = e.reason === 'access_denied' ? 'access_denied' : 'other';
          setError(t(`settings:huaweiHealth.failed.${reason}`));
          return false;
        }
        setError(errorMessage(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const connectManualToken = useCallback(
    async (input: { accessToken: string; clientId?: string; displayName?: string }): Promise<boolean> => {
      setError(null);
      setBusy(true);
      try {
        await connectHuaweiManualToken(input);
        await reload();
        return true;
      } catch (e) {
        setError(errorMessage(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const disconnect = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await disconnectHuaweiHealth(db);
      setLastResult(null);
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [db, reload]);

  const syncNow = useCallback(async (): Promise<TwoWaySyncResult | null> => {
    setError(null);
    setSyncing(true);
    setProgress(0);
    cancelledRef.current = false;
    try {
      const res = await runTwoWayHuaweiSync(db, {
        isCancelled: () => cancelledRef.current,
        onProgress: setProgress,
        pushSteps: settings.pushSteps,
      });
      setLastResult(res);
      await reload();
      return res;
    } catch (e) {
      if (e instanceof HuaweiHealthNotConnectedError) {
        setError(t('settings:huaweiHealth.expired'));
        await reload();
      } else {
        setError(errorMessage(e));
      }
      return null;
    } finally {
      setSyncing(false);
    }
  }, [db, settings.pushSteps, reload]);

  const cancelSync = useCallback(() => {
    cancelledRef.current = true;
  }, []);

  const pushWorkout = useCallback(
    async (workoutId: number): Promise<HuaweiUploadRow> => {
      setError(null);
      try {
        const row = await pushSingleWorkoutToHuawei(db, workoutId);
        await reload();
        return row;
      } catch (e) {
        if (e instanceof HuaweiHealthNotConnectedError) {
          setError(t('settings:huaweiHealth.expired'));
          await reload();
        }
        throw e;
      }
    },
    [db, reload],
  );

  const setAutoSync = useCallback(
    async (on: boolean) => {
      await setHuaweiHealthAutoSync(db, on);
      await reload();
    },
    [db, reload],
  );

  const setPushSteps = useCallback(
    async (on: boolean) => {
      await setHuaweiHealthPushSteps(db, on);
      await reload();
    },
    [db, reload],
  );

  const value = useMemo<HuaweiHealthContextValue>(
    () => ({
      session,
      credentials,
      settings,
      storedSync,
      connected,
      busy,
      syncing,
      progress,
      error,
      lastResult,
      saveCredentials,
      connectOAuth,
      connectManualToken,
      disconnect,
      syncNow,
      cancelSync,
      pushWorkout,
      setAutoSync,
      setPushSteps,
      refresh: reload,
    }),
    [
      session,
      credentials,
      settings,
      storedSync,
      connected,
      busy,
      syncing,
      progress,
      error,
      lastResult,
      saveCredentials,
      connectOAuth,
      connectManualToken,
      disconnect,
      syncNow,
      cancelSync,
      pushWorkout,
      setAutoSync,
      setPushSteps,
      reload,
    ],
  );

  return <HuaweiHealthContext.Provider value={value}>{children}</HuaweiHealthContext.Provider>;
}
