import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_TODAY_CARDS,
  isDefaultTodayCards,
  moveTodayCard,
  parseTodayCards,
  setTodayCardHidden,
  TODAY_CARD_IDS,
  TODAY_CARD_LABELS,
  type TodayCardId,
  type TodayCardPrefs,
} from './todayCards';

export {
  DEFAULT_TODAY_CARDS,
  isDefaultTodayCards,
  moveTodayCard,
  parseTodayCards,
  setTodayCardHidden,
  TODAY_CARD_IDS,
  TODAY_CARD_LABELS,
  type TodayCardId,
  type TodayCardPrefs,
};

const STORAGE_KEY = 'cohealth.today.cards.v1';

let cached: TodayCardPrefs | null = null;
const listeners = new Set<() => void>();

function readStore(): TodayCardPrefs {
  if (cached) return cached;
  try {
    cached = parseTodayCards(Storage.getItemSync(STORAGE_KEY));
  } catch {
    cached = DEFAULT_TODAY_CARDS;
  }
  return cached;
}

function writeStore(next: TodayCardPrefs): void {
  cached = next;
  try {
    Storage.setItemSync(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal
  }
  for (const listener of listeners) listener();
}

export function useTodayCards() {
  const [prefs, setPrefs] = useState<TodayCardPrefs>(() => readStore());

  useEffect(() => {
    const onChange = () => setPrefs(readStore());
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const setHidden = useCallback((id: TodayCardId, hide: boolean) => {
    writeStore(setTodayCardHidden(readStore(), id, hide));
  }, []);

  const move = useCallback((id: TodayCardId, delta: number) => {
    writeStore(moveTodayCard(readStore(), id, delta));
  }, []);

  const reset = useCallback(() => {
    writeStore(DEFAULT_TODAY_CARDS);
  }, []);

  return { prefs, setHidden, move, reset };
}
