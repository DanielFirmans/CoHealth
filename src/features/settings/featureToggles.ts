import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';

export const COACH_FEATURE_KEY = 'cohealth.feature.coach';
export const AI_FEATURE_KEY = 'cohealth.feature.ai';

export interface FeatureToggles {
  coachEnabled: boolean;
  aiEnabled: boolean;
}

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function getCoachEnabled(): boolean {
  try {
    return Storage.getItemSync(COACH_FEATURE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCoachEnabled(enabled: boolean): void {
  if (enabled) Storage.setItemSync(COACH_FEATURE_KEY, '1');
  else Storage.removeItemSync(COACH_FEATURE_KEY);
  notify();
}

export function getAiEnabled(): boolean {
  try {
    return Storage.getItemSync(AI_FEATURE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAiEnabled(enabled: boolean): void {
  if (enabled) Storage.setItemSync(AI_FEATURE_KEY, '1');
  else Storage.removeItemSync(AI_FEATURE_KEY);
  notify();
}

export function useFeatureToggles(): FeatureToggles {
  const [state, setState] = useState<FeatureToggles>(() => ({
    coachEnabled: getCoachEnabled(),
    aiEnabled: getAiEnabled(),
  }));

  useEffect(() => {
    const sync = () => setState({ coachEnabled: getCoachEnabled(), aiEnabled: getAiEnabled() });
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return state;
}
