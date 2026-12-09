import { describe, expect, test } from 'bun:test';

import { FIT_BRAND } from './brand';
import { applyCustomTitle, brandWithName, defaultCustomTitle } from './brandPrefs';

describe('stickers/brandPrefs', () => {
  test('brandWithName uses custom name or falls back to CoHealth', () => {
    expect(brandWithName('  Lari Pagi Club ').name).toBe('Lari Pagi Club');
    expect(brandWithName('   ').name).toBe(FIT_BRAND.name);
    expect(brandWithName('Custom').link).toBe('');
    expect(brandWithName('Custom').logo('dark')).toEqual(FIT_BRAND.logo('dark'));
  });

  test('defaultCustomTitle reads primary title field across subject kinds', () => {
    expect(defaultCustomTitle({ run: { sport: 'Trail Run' } })).toBe('Trail Run');
    expect(defaultCustomTitle({ strength: { name: 'Upper Body' } })).toBe('Upper Body');
    expect(defaultCustomTitle({ ready: { headline: 'Siap Latihan' } })).toBe('Siap Latihan');
    expect(defaultCustomTitle({ plan: { name: '5K Sub 25' } })).toBe('5K Sub 25');
    expect(defaultCustomTitle({ milestone: { title: 'Rekor Baru' } })).toBe('Rekor Baru');
    expect(defaultCustomTitle({})).toBe('');
  });

  test('applyCustomTitle replaces card title cleanly without mutating original object', () => {
    const orig = { run: { sport: 'Running', distanceKm: 5 }, milestone: { title: 'Fastest 5K' } };
    const updated = applyCustomTitle(orig, 'Minggu Pagi');
    expect((updated.run as { sport: string }).sport).toBe('Minggu Pagi');
    expect((updated.milestone as { title: string }).title).toBe('Minggu Pagi');
    expect((orig.run as { sport: string }).sport).toBe('Running');
    expect(applyCustomTitle(orig, '  ')).toBe(orig);
  });
});
