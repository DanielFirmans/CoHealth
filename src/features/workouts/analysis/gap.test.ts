import { describe, expect, it } from 'bun:test';

import { averageGapSecKm, computeGapSeries, computeSplitGap, minettiCostRatio } from './gap';

describe('Grade Adjusted Pace (GAP)', () => {
  it('evaluates Minetti energy cost across flat, uphill and downhill gradients', () => {
    expect(minettiCostRatio(0)).toBeCloseTo(1, 5);
    expect(minettiCostRatio(0.1)).toBeGreaterThan(1.4);
    expect(minettiCostRatio(-0.1)).toBeLessThan(0.85);
    // Steep descent induces braking energy cost higher than gentle descent
    expect(minettiCostRatio(-0.35)).toBeGreaterThan(minettiCostRatio(-0.1));
  });

  it('computes faster GAP uphill and slower GAP downhill', () => {
    const n = 10;
    const dist = Array.from({ length: n }, (_, i) => i * 20);
    const pace = Array.from({ length: n }, () => 360); // 6:00/km raw
    const uphill = Array.from({ length: n }, (_, i) => 100 + i * 2); // +10% grade
    const downhill = Array.from({ length: n }, (_, i) => 200 - i * 2); // -10% grade

    const upGap = computeGapSeries({ n, dist, alt: uphill, pace })!;
    const downGap = computeGapSeries({ n, dist, alt: downhill, pace })!;
    expect(upGap).not.toBeNull();
    expect(downGap).not.toBeNull();
    expect(upGap[4]!).toBeLessThan(300);
    expect(downGap[4]!).toBeGreaterThan(390);
    expect(averageGapSecKm(upGap)!).toBeLessThan(300);
  });

  it('returns null when altitude or distance is missing or flat-constant', () => {
    expect(computeGapSeries({ n: 5, dist: [0, 10, 20, 30, 40], alt: null, pace: [300, 300, 300, 300, 300] })).toBeNull();
    expect(computeGapSeries({ n: 5, dist: [0, 10, 20, 30, 40], alt: [10, 10, 10, 10, 10], pace: [300, 300, 300, 300, 300] })).toBeNull();
    expect(averageGapSecKm(null)).toBeNull();
  });

  it('computes split GAP from sample slice or elevation fallback', () => {
    const gap = [280, 290, 300, 310, 320];
    expect(computeSplitGap({ distM: 1000, paceSecKm: 330, gainM: 40, lossM: 0 }, gap, 0, 2)).toBe(290);
    expect(computeSplitGap({ distM: 1000, paceSecKm: 360, gainM: 100, lossM: 0 }, null, 0, 2)!).toBeLessThan(280);
  });
});
