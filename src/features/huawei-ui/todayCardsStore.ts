import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import {
  CARD_HEIGHT_MAX_PX,
  CARD_HEIGHT_MIN_PX,
  CARD_HEIGHT_PX,
  clampCardHeightPx,
  DEFAULT_CARD_SIZES,
  DEFAULT_TODAY_CARDS,
  getCardSize,
  isDefaultTodayCards,
  moveTodayCard,
  moveTodayCardTo,
  parseTodayCards,
  resolveCardHeightPx,
  setTodayCardHidden,
  setTodayCardSize,
  TODAY_CARD_IDS,
  TODAY_CARD_LABELS,
  TODAY_CARD_META,
  type CardHeight,
  type CardSpan,
  type TodayCardId,
  type TodayCardPrefs,
  type TodayCardSize,
} from './todayCards';

export {
  CARD_HEIGHT_MAX_PX,
  CARD_HEIGHT_MIN_PX,
  CARD_HEIGHT_PX,
  clampCardHeightPx,
  DEFAULT_CARD_SIZES,
  DEFAULT_TODAY_CARDS,
  getCardSize,
  isDefaultTodayCards,
  moveTodayCard,
  moveTodayCardTo,
  parseTodayCards,
  resolveCardHeightPx,
  setTodayCardHidden,
  setTodayCardSize,
  TODAY_CARD_IDS,
  TODAY_CARD_LABELS,
  TODAY_CARD_META,
  type CardHeight,
  type CardSpan,
  type TodayCardId,
  type TodayCardPrefs,
  type TodayCardSize,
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

  const moveTo = useCallback((id: TodayCardId, toIndex: number) => {
    writeStore(moveTodayCardTo(readStore(), id, toIndex));
  }, []);

  const setSize = useCallback((id: TodayCardId, patch: Partial<TodayCardSize>) => {
    writeStore(setTodayCardSize(readStore(), id, patch));
  }, []);

  const reset = useCallback(() => {
    writeStore(DEFAULT_TODAY_CARDS);
  }, []);

  return { prefs, setHidden, move, moveTo, setSize, reset };
}
