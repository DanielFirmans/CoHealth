/**
 * CoHealth's HD Ring Logo brand art for the engine's `brand` layers,
 * matching the Stitch `HD Ring Logo (Code)` proportions (`r=136/512`, `stroke-width=66/512`, `#FF6E3B`).
 */
import type { BrandMarks, LogoItem } from './core/resolve';

const RING = 'M256 120a136 136 0 1 0 0.01 0z';

function items(ring: string): LogoItem[] {
  return [{ d: RING, stroke: { color: ring, width: 66, cap: 'round' } }];
}

export const FIT_BRAND: BrandMarks = {
  name: 'CoHealth', // i18n-ok: brand
  link: '',
  logo(tone) {
    const viewBox: [number, number, number, number] = [0, 0, 512, 512];
    if (tone === 'light') return { viewBox, items: items('#FF6E3B') };
    if (tone === 'dark') return { viewBox, items: items('#FF6E3B') };
    return { viewBox, items: items('$fg') };
  },
};
