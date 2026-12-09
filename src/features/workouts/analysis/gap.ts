import type { AnalysisSplit } from './types';

/** Minetti et al. (2002) flat running energy cost (J/(kg·m)). */
const C0 = 3.6;
/** Minimum horizontal distance window (m) to estimate local gradient without GPS noise spikes. */
const GRADIENT_WINDOW_M = 30;
const MIN_GAP_SPAN_M = 10;
const MIN_PACE_SEC_KM = 60;
const MAX_PACE_SEC_KM = 1800;

/**
 * Relative metabolic cost factor at slope `grade` (rise / run, clamped to [-0.45, +0.45]) using Minetti's polynomial.
 * Returns `> 1` uphill (slower pace corresponds to faster flat-equivalent GAP) and `< 1` on gentle downhills.
 */
export function minettiCostRatio(grade: number): number {
  const g = Math.max(-0.45, Math.min(0.45, Number.isFinite(grade) ? grade : 0));
  const cost = 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + C0;
  return Math.max(0.55, cost / C0);
}

function clampPace(secPerKm: number): number {
  return Math.round(Math.max(MIN_PACE_SEC_KM, Math.min(MAX_PACE_SEC_KM, secPerKm)));
}

/**
 * Computes Grade Adjusted Pace (seconds/km) per sample using smoothed elevation + cumulative distance.
 * Returns null if distance, pace, or at least two varying altitude samples are missing.
 */
export function computeGapSeries(input: {
  n: number;
  dist: readonly number[] | null;
  alt: readonly (number | null)[] | null;
  pace: readonly (number | null)[] | null;
}): (number | null)[] | null {
  const { n, dist, alt, pace } = input;
  if (n < 2 || !dist || !alt || !pace) return null;

  let minAlt = Infinity;
  let maxAlt = -Infinity;
  let validAltCount = 0;
  for (let i = 0; i < n; i++) {
    const a = alt[i];
    if (a !== null && a !== undefined && Number.isFinite(a)) {
      validAltCount += 1;
      if (a < minAlt) minAlt = a;
      if (a > maxAlt) maxAlt = a;
    }
  }
  if (validAltCount < 2 || maxAlt - minAlt < 0.5) return null;

  const out: (number | null)[] = new Array(n).fill(null);
  let validGap = 0;

  for (let i = 0; i < n; i++) {
    const p = pace[i];
    if (p === null || p === undefined || !Number.isFinite(p) || p <= 0) continue;

    const dCenter = dist[i] ?? 0;
    let lo = i;
    while (lo > 0 && (dCenter - (dist[lo] ?? 0) < GRADIENT_WINDOW_M / 2 || alt[lo] === null)) lo -= 1;
    let hi = i;
    while (hi < n - 1 && ((dist[hi] ?? 0) - dCenter < GRADIENT_WINDOW_M / 2 || alt[hi] === null)) hi += 1;

    const aLo = alt[lo];
    const aHi = alt[hi];
    const dSpan = (dist[hi] ?? 0) - (dist[lo] ?? 0);
    let grade = 0;
    if (aLo !== null && aLo !== undefined && aHi !== null && aHi !== undefined && Number.isFinite(aLo) && Number.isFinite(aHi) && dSpan >= MIN_GAP_SPAN_M) {
      grade = (aHi - aLo) / dSpan;
    }

    out[i] = clampPace(p / minettiCostRatio(grade));
    validGap += 1;
  }

  return validGap >= 2 ? out : null;
}

/** Computes one split's GAP (sec/km) from the GAP sample slice `[startIdx, endIdx]` or net split grade fallback. */
export function computeSplitGap(
  split: Pick<AnalysisSplit, 'distM' | 'paceSecKm' | 'gainM' | 'lossM'>,
  gapSeries: readonly (number | null)[] | null,
  startIdx: number,
  endIdx: number,
): number | null {
  if (gapSeries) {
    let sum = 0;
    let count = 0;
    const from = Math.max(0, startIdx);
    const to = Math.min(gapSeries.length - 1, endIdx);
    for (let i = from; i <= to; i++) {
      const g = gapSeries[i];
      if (g !== null && g !== undefined && Number.isFinite(g) && g > 0) {
        sum += g;
        count += 1;
      }
    }
    if (count > 0) return clampPace(sum / count);
  }
  if (split.paceSecKm !== null && split.paceSecKm > 0 && split.distM >= MIN_GAP_SPAN_M && (split.gainM !== null || split.lossM !== null)) {
    const net = (split.gainM ?? 0) - (split.lossM ?? 0);
    return clampPace(split.paceSecKm / minettiCostRatio(net / split.distM));
  }
  return null;
}

/** Arithmetic mean of valid GAP samples rounded to integer sec/km, or null if unavailable. */
export function averageGapSecKm(gapSeries: readonly (number | null)[] | null | undefined): number | null {
  if (!gapSeries) return null;
  let sum = 0;
  let count = 0;
  for (const g of gapSeries) {
    if (g !== null && g !== undefined && Number.isFinite(g) && g > 0) {
      sum += g;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : null;
}
