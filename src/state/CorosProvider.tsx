import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isIos } from '@/components/IosUnavailable';
import { errorMessage } from '@/format';
import { corosLogin, corosVerifyToken, redactToken } from '@/features/coros/client';
import type { CorosRegion } from '@/features/coros/constants';
import {
  clearCorosConnection,
  getCorosSettings,
  saveCorosConnection,
  setCorosAutoUpload,
  type CorosSettings,
} from '@/features/coros/store';
import { clearCorosAccessToken, getCorosAccessToken, setCorosAccessToken } from '@/features/coros/tokenVault';
import { autoUploadNewWorkoutsToCoros } from '@/features/coros/upload';
import { useWatch } from '@/state/WatchProvider';

const AUTO_UPLOAD_DEBOUNCE_MS = 3_000;

export interface CorosContextValue {
  settings: CorosSettings;
  connected: boolean;
  hasToken: boolean;
  authExpired: boolean;
  busy: boolean;
  error: string | null;
  connectWithCredentials: (email: string, password: string) => Promise<boolean>;
  connectWithToken: (token: string, region: CorosRegion) => Promise<boolean>;
  disconnect: () => Promise<void>;
  setAutoUpload: (on: boolean) => Promise<void>;
  markAuthExpired: () => void;
  refresh: () => Promise<void>;
}

const EMPTY: CorosSettings = {
  connectedAt: null,
  userId: null,
  region: 'en',
  email: null,
  nickname: null,
  autoUpload: true,
};

const CorosContext = createContext<CorosContextValue | null>(null);

export function useCoros(): CorosContextValue {
  const value = useContext(CorosContext);
  if (!value) throw new Error('useCoros must be used inside CorosProvider');
  return value;
}

/** Manages the local COROS Training Hub session (token in SecureStore, state in SQLite) and auto-upload after watch sync. */
export function CorosProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { dataVersion } = useWatch();
  const [settings, setSettings] = useState<CorosSettings>(EMPTY);
  const [hasToken, setHasToken] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foreground, setForeground] = useState(0);
  const markAuthExpired = useCallback(() => setAuthExpired(true), []);

  const reload = useCallback(async () => {
    const [stored, token] = await Promise.all([getCorosSettings(db), getCorosAccessToken()]);
    setSettings(stored);
    setHasToken(Boolean(token));
  }, [db]);

  useEffect(() => {
    let live = true;
    (async () => {
      const [stored, token] = await Promise.all([getCorosSettings(db), getCorosAccessToken()]);
      if (!live) return;
      setSettings(stored);
      setHasToken(Boolean(token));
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [db]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForeground((n) => n + 1);
    });
    return () => subscription.remove();
  }, []);

  const connected = settings.connectedAt !== null && settings.userId !== null && hasToken;

  useEffect(() => {
    if (!connected || !settings.autoUpload) return;
    const timer = setTimeout(() => {
      if (isIos && AppState.currentState !== 'active') return;
      void autoUploadNewWorkoutsToCoros(db, { onAuthExpired: markAuthExpired })
        .then(() => reload())
        .catch(() => {});
    }, AUTO_UPLOAD_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [db, connected, settings.autoUpload, dataVersion, foreground, reload, markAuthExpired]);

  const connectWithCredentials = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setError(null);
      setBusy(true);
      try {
        const session = await corosLogin({ email, password });
        await setCorosAccessToken(session.accessToken);
        await saveCorosConnection(db, {
          userId: session.userId,
          region: session.region,
          email: session.email,
          nickname: session.nickname,
        });
        setAuthExpired(false);
        await reload();
        return true;
      } catch (e) {
        setError(errorMessage(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [db, reload],
  );

  const connectWithToken = useCallback(
    async (token: string, region: CorosRegion): Promise<boolean> => {
      setError(null);
      setBusy(true);
      const trimmed = token.trim();
      try {
        const session = await corosVerifyToken(trimmed, region);
        await setCorosAccessToken(session.accessToken);
        await saveCorosConnection(db, {
          userId: session.userId,
          region: session.region,
          email: session.email,
          nickname: session.nickname,
        });
        setAuthExpired(false);
        await reload();
        return true;
      } catch (e) {
        setError(redactToken(errorMessage(e), trimmed));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [db, reload],
  );

  const disconnect = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await clearCorosAccessToken();
      await clearCorosConnection(db);
      setAuthExpired(false);
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [db, reload]);

  const setAutoUpload = useCallback(
    async (on: boolean) => {
      await setCorosAutoUpload(db, on);
      await reload();
    },
    [db, reload],
  );

  const value = useMemo<CorosContextValue>(
    () => ({
      settings,
      connected,
      hasToken,
      authExpired,
      busy,
      error,
      connectWithCredentials,
      connectWithToken,
      disconnect,
      setAutoUpload,
      markAuthExpired,
      refresh: reload,
    }),
    [settings, connected, hasToken, authExpired, busy, error, connectWithCredentials, connectWithToken, disconnect, setAutoUpload, markAuthExpired, reload],
  );

  return <CorosContext.Provider value={value}>{children}</CorosContext.Provider>;
}
