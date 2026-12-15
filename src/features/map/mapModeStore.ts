import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { MAP_MODES, parseMapMode, type MapMode } from './mapMode';

export { MAP_MODES, parseMapMode, type MapMode };

const MODE_KEY = 'cohealth.map.mode.v1';
const PITCH_KEY = 'cohealth.map.pitch3d.v1';

let cachedMode: MapMode | null = null;
let cachedPitch3d: boolean | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function getMapMode(): MapMode {
  if (cachedMode !== null) return cachedMode;
  try {
    cachedMode = parseMapMode(Storage.getItemSync(MODE_KEY));
  } catch {
    cachedMode = 'dark';
  }
  return cachedMode;
}

export function setMapMode(next: MapMode): void {
  if (cachedMode === next) return;
  cachedMode = next;
  try {
    Storage.setItemSync(MODE_KEY, next);
  } catch {
    // Non-fatal
  }
  notify();
}

export function getMapPitch3d(): boolean {
  if (cachedPitch3d !== null) return cachedPitch3d;
  try {
    cachedPitch3d = Storage.getItemSync(PITCH_KEY) === '1';
  } catch {
    cachedPitch3d = false;
  }
  return cachedPitch3d;
}

export function setMapPitch3d(next: boolean): void {
  if (cachedPitch3d === next) return;
  cachedPitch3d = next;
  try {
    Storage.setItemSync(PITCH_KEY, next ? '1' : '0');
  } catch {
    // Non-fatal
  }
  notify();
}

export function useMapMode() {
  const [mode, setModeState] = useState<MapMode>(() => getMapMode());
  const [pitch3d, setPitchState] = useState<boolean>(() => getMapPitch3d());

  useEffect(() => {
    const sync = () => {
      setModeState(getMapMode());
      setPitchState(getMapPitch3d());
    };
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const changeMode = useCallback((next: MapMode) => setMapMode(next), []);
  const togglePitch3d = useCallback(() => setMapPitch3d(!getMapPitch3d()), []);

  return { mode, setMode: changeMode, pitch3d, togglePitch3d };
}
