/**
 * CoHealth's brand art for the engine's `brand` layers: the app icon's orange ring mark (`assets/icon.png`),
 * redrawn as path items without any external referral link.
 */
import type { BrandMarks, LogoItem } from './core/resolve';

const RING = 'M512 212a300 300 0 1 0 0.01 0z';

function items(ring: string): LogoItem[] {
  return [{ d: RING, stroke: { color: ring, width: 150, cap: 'round' } }];
}

export const FIT_BRAND: BrandMarks = {
  name: 'CoHealth', // i18n-ok: brand
  link: '',
  logo(tone) {
    const viewBox: [number, number, number, number] = [0, 0, 1024, 1024];
    if (tone === 'light') return { viewBox, items: items('#FF8A4C') };
    if (tone === 'dark') return { viewBox, items: items('#FF6B3D') };
    return { viewBox, items: items('$fg') };
  },
};
