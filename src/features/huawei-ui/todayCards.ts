export const TODAY_CARD_IDS = [
  'reports',
  'heart',
  'sleep',
  'spo2',
  'weight',
  'workouts',
  'stress',
  'hrv',
] as const;

export type TodayCardId = (typeof TODAY_CARD_IDS)[number];

export interface TodayCardPrefs {
  order: readonly TodayCardId[];
  hidden: readonly TodayCardId[];
}

export const TODAY_CARD_LABELS: Record<TodayCardId, string> = {
  reports: 'Weekly & Monthly Reports',
  heart: 'Heart rate',
  sleep: 'Sleep',
  spo2: 'SpO₂ (Blood oxygen)',
  weight: 'Weight',
  workouts: 'Exercise records',
  stress: 'Stress',
  hrv: 'HRV & Recovery',
};

export const DEFAULT_TODAY_CARDS: TodayCardPrefs = {
  order: TODAY_CARD_IDS,
  hidden: [],
};

const KNOWN = new Set<string>(TODAY_CARD_IDS);

function uniqueKnown(raw: unknown): TodayCardId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TodayCardId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && KNOWN.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item as TodayCardId);
    }
  }
  return out;
}

export function normalizeTodayCards(order: unknown, hidden: unknown): TodayCardPrefs {
  const chosen = uniqueKnown(order);
  const have = new Set<string>(chosen);
  return {
    order: [...chosen, ...TODAY_CARD_IDS.filter((id) => !have.has(id))],
    hidden: uniqueKnown(hidden),
  };
}

export function parseTodayCards(raw: string | null): TodayCardPrefs {
  if (!raw) return DEFAULT_TODAY_CARDS;
  try {
    const parsed = JSON.parse(raw) as { order?: unknown; hidden?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_TODAY_CARDS;
    return normalizeTodayCards(parsed.order, parsed.hidden);
  } catch {
    return DEFAULT_TODAY_CARDS;
  }
}

export function moveTodayCard(prefs: TodayCardPrefs, id: TodayCardId, delta: number): TodayCardPrefs {
  const from = prefs.order.indexOf(id);
  if (from === -1) return prefs;
  const to = Math.max(0, Math.min(prefs.order.length - 1, from + delta));
  if (to === from) return prefs;
  const next = [...prefs.order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return { order: next, hidden: prefs.hidden };
}

export function setTodayCardHidden(prefs: TodayCardPrefs, id: TodayCardId, hide: boolean): TodayCardPrefs {
  const isHidden = prefs.hidden.includes(id);
  if (isHidden === hide) return prefs;
  return {
    order: prefs.order,
    hidden: hide ? [...prefs.hidden, id] : prefs.hidden.filter((h) => h !== id),
  };
}

export function isDefaultTodayCards(prefs: TodayCardPrefs): boolean {
  return prefs.hidden.length === 0 && prefs.order.every((id, i) => id === TODAY_CARD_IDS[i]);
}
