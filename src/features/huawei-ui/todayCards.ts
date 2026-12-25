export const TODAY_CARD_IDS = [
  'reports',
  'workouts',
  'heart',
  'sleep',
  'spo2',
  'weight',
  'emotion',
  'cycle',
  'hrv',
] as const;

export type TodayCardId = (typeof TODAY_CARD_IDS)[number];

export type CardSpan = 'half' | 'full';
export type CardHeight = 'compact' | 'standard' | 'tall';

export interface TodayCardSize {
  span: CardSpan;
  height: CardHeight;
  /** Optional free-form minimum height in dp (`84..260`); overrides `height` preset when set. */
  heightPx?: number;
}

export const CARD_HEIGHT_MIN_PX = 84;
export const CARD_HEIGHT_MAX_PX = 260;

export const CARD_HEIGHT_PX: Record<CardHeight, number> = {
  compact: 92,
  standard: 126,
  tall: 184,
};

export function clampCardHeightPx(px: number): number {
  return Math.max(CARD_HEIGHT_MIN_PX, Math.min(CARD_HEIGHT_MAX_PX, Math.round(px)));
}

export function resolveCardHeightPx(size: TodayCardSize): number {
  return size.heightPx !== undefined ? clampCardHeightPx(size.heightPx) : CARD_HEIGHT_PX[size.height];
}

export interface TodayCardPrefs {
  order: readonly TodayCardId[];
  hidden: readonly TodayCardId[];
  sizes: Partial<Record<TodayCardId, TodayCardSize>>;
}

export const TODAY_CARD_LABELS: Record<TodayCardId, string> = {
  reports: 'Weekly & Monthly Reports',
  workouts: 'Exercise records',
  heart: 'Heart rate',
  sleep: 'Sleep',
  spo2: 'SpO₂ (Blood oxygen)',
  weight: 'Weight',
  emotion: 'Emotional wellbeing',
  cycle: 'Cycle Calendar',
  hrv: 'HRV & Recovery',
};

export const TODAY_CARD_META: Record<TodayCardId, { icon: string; color: string; short: string }> = {
  reports: { icon: 'bar-chart', color: '#FF6600', short: 'Reports' },
  workouts: { icon: 'walk', color: '#22C55E', short: 'Exercise' },
  heart: { icon: 'heart', color: '#F43F5E', short: 'Heart' },
  sleep: { icon: 'moon', color: '#A78BFA', short: 'Sleep' },
  spo2: { icon: 'water', color: '#38BDF8', short: 'SpO₂' },
  weight: { icon: 'scale-outline', color: '#14B8A6', short: 'Weight' },
  emotion: { icon: 'happy-outline', color: '#2DD4BF', short: 'Emotion' },
  cycle: { icon: 'flower-outline', color: '#FB7185', short: 'Cycle' },
  hrv: { icon: 'pulse', color: '#34D399', short: 'HRV' },
};

export const DEFAULT_CARD_SIZES: Record<TodayCardId, TodayCardSize> = {
  reports: { span: 'full', height: 'compact' },
  workouts: { span: 'half', height: 'tall' },
  heart: { span: 'half', height: 'standard' },
  sleep: { span: 'half', height: 'standard' },
  spo2: { span: 'half', height: 'standard' },
  weight: { span: 'half', height: 'standard' },
  emotion: { span: 'half', height: 'tall' },
  cycle: { span: 'half', height: 'tall' },
  hrv: { span: 'half', height: 'compact' },
};

export const DEFAULT_TODAY_CARDS: TodayCardPrefs = {
  order: TODAY_CARD_IDS,
  hidden: [],
  sizes: {},
};

const KNOWN = new Set<string>(TODAY_CARD_IDS);

function migrateCardId(raw: string): string {
  return raw === 'stress' ? 'emotion' : raw;
}

function uniqueKnown(raw: unknown): TodayCardId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TodayCardId[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const mapped = migrateCardId(item);
    if (KNOWN.has(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped as TodayCardId);
    }
  }
  return out;
}

function sanitizeSizes(raw: unknown): Partial<Record<TodayCardId, TodayCardSize>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Partial<Record<TodayCardId, TodayCardSize>> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const mapped = migrateCardId(key);
    if (!KNOWN.has(mapped) || !val || typeof val !== 'object') continue;
    const rec = val as { span?: unknown; height?: unknown; heightPx?: unknown };
    const span: CardSpan = rec.span === 'full' || rec.span === 'half' ? rec.span : DEFAULT_CARD_SIZES[mapped as TodayCardId].span;
    const height: CardHeight =
      rec.height === 'compact' || rec.height === 'standard' || rec.height === 'tall'
        ? rec.height
        : DEFAULT_CARD_SIZES[mapped as TodayCardId].height;
    const heightPx =
      typeof rec.heightPx === 'number' && Number.isFinite(rec.heightPx) ? clampCardHeightPx(rec.heightPx) : undefined;
    out[mapped as TodayCardId] = heightPx !== undefined ? { span, height, heightPx } : { span, height };
  }
  return out;
}

export function getCardSize(prefs: TodayCardPrefs, id: TodayCardId): TodayCardSize {
  return prefs.sizes[id] ?? DEFAULT_CARD_SIZES[id];
}

export function normalizeTodayCards(order: unknown, hidden: unknown, sizes?: unknown): TodayCardPrefs {
  const chosen = uniqueKnown(order);
  const have = new Set<string>(chosen);
  return {
    order: [...chosen, ...TODAY_CARD_IDS.filter((id) => !have.has(id))],
    hidden: uniqueKnown(hidden),
    sizes: sanitizeSizes(sizes),
  };
}

export function parseTodayCards(raw: string | null): TodayCardPrefs {
  if (!raw) return DEFAULT_TODAY_CARDS;
  try {
    const parsed = JSON.parse(raw) as { order?: unknown; hidden?: unknown; sizes?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_TODAY_CARDS;
    return normalizeTodayCards(parsed.order, parsed.hidden, parsed.sizes);
  } catch {
    return DEFAULT_TODAY_CARDS;
  }
}

export function moveTodayCard(prefs: TodayCardPrefs, id: TodayCardId, delta: number): TodayCardPrefs {
  const from = prefs.order.indexOf(id);
  if (from === -1) return prefs;
  return moveTodayCardTo(prefs, id, from + delta);
}

export function moveTodayCardTo(prefs: TodayCardPrefs, id: TodayCardId, targetIndex: number): TodayCardPrefs {
  const from = prefs.order.indexOf(id);
  if (from === -1) return prefs;
  const to = Math.max(0, Math.min(prefs.order.length - 1, targetIndex));
  if (to === from) return prefs;
  const next = [...prefs.order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return { ...prefs, order: next };
}

export function setTodayCardHidden(prefs: TodayCardPrefs, id: TodayCardId, hide: boolean): TodayCardPrefs {
  const isHidden = prefs.hidden.includes(id);
  if (isHidden === hide) return prefs;
  return {
    ...prefs,
    hidden: hide ? [...prefs.hidden, id] : prefs.hidden.filter((h) => h !== id),
  };
}

export function setTodayCardSize(prefs: TodayCardPrefs, id: TodayCardId, patch: Partial<TodayCardSize>): TodayCardPrefs {
  const cur = getCardSize(prefs, id);
  const next: TodayCardSize = { ...cur, ...patch };
  if ('height' in patch && !('heightPx' in patch)) delete next.heightPx;
  else if (next.heightPx !== undefined) next.heightPx = clampCardHeightPx(next.heightPx);
  return {
    ...prefs,
    sizes: { ...prefs.sizes, [id]: next },
  };
}

export function isDefaultTodayCards(prefs: TodayCardPrefs): boolean {
  const hasCustomSize = Object.entries(prefs.sizes).some(([k, v]) => {
    const def = DEFAULT_CARD_SIZES[k as TodayCardId];
    return v && def && (v.span !== def.span || v.height !== def.height || v.heightPx !== undefined);
  });
  return !hasCustomSize && prefs.hidden.length === 0 && prefs.order.every((id, i) => id === TODAY_CARD_IDS[i]);
}
