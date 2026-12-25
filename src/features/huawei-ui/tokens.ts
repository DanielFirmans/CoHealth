import { useTheme } from '@/theme';

/**
 * CoHealth design tokens (AMOLED dark & crisp light palettes).
 */
export const HW_DARK = {
  surface: '#000000',
  surfaceLow: '#141414',
  surfaceCard: '#1F1F1F',
  surfaceHigh: '#2C2C2E',
  surfaceHighest: '#3A3A3C',
  outline: '#48484A',
  outlineVariant: '#2C2C2E',
  text: '#F5F5F7',
  textMuted: '#A1A1A6',
  primary: '#F96928',
  onPrimary: '#000000',
  secondary: '#8B74FF',
  tertiary: '#00C49A',
  accentRed: '#FF3B30',
  accentPink: '#FF3B6B',
  accentBlue: '#2979FF',
  accentSky: '#3E9BFF',
  accentYellow: '#FFB800',
  accentGreen: '#30B85A',
  error: '#FF453A',
} as const;

export const HW_LIGHT = {
  surface: '#F2F2F7',
  surfaceLow: '#F7F7FA',
  surfaceCard: '#FFFFFF',
  surfaceHigh: '#E5E5EA',
  surfaceHighest: '#D8D8DF',
  outline: '#C7C7CC',
  outlineVariant: '#E2E2E8',
  text: '#111114',
  textMuted: '#63636A',
  primary: '#F96928',
  onPrimary: '#FFFFFF',
  secondary: '#6D55E8',
  tertiary: '#008F72',
  accentRed: '#DC2626',
  accentPink: '#E11D5A',
  accentBlue: '#1D64E0',
  accentSky: '#0284C7',
  accentYellow: '#D97706',
  accentGreen: '#16A34A',
  error: '#DC2626',
} as const;

export type HwPalette = { readonly [K in keyof typeof HW_DARK]: string };

export const HW: HwPalette = HW_DARK;

/** Returns the reactive dark/light CoHealth palette matching the current `ThemeProvider` scheme. */
export function useHwColors(): HwPalette {
  const { scheme } = useTheme();
  return scheme === 'light' ? HW_LIGHT : HW_DARK;
}

export const HW_RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  card: 20,
  xl: 24,
  pill: 999,
} as const;

export const HW_SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

/** Formats pace in `5'42"` style (or `--` if invalid/under 10m). */
export function formatPacePrime(distanceM: number, durationSec: number): string {
  if (distanceM < 10 || durationSec <= 0) return '--';
  const secPerKm = Math.round((durationSec * 1000) / distanceM);
  if (secPerKm <= 0 || secPerKm > 3600) return '--';
  const mins = Math.floor(secPerKm / 60);
  const secs = secPerKm % 60;
  return `${mins}'${String(secs).padStart(2, '0')}"`;
}

/** Formats duration in `Xh Ym` or `Ym` style. */
export function formatHoursMins(totalSec: number): { hours: number; mins: number; label: string } {
  const safe = Math.max(0, Math.round(totalSec));
  const totalMins = Math.floor(safe / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const label = hours > 0 ? `${hours} h ${mins} min` : `${mins} min`;
  return { hours, mins, label };
}
