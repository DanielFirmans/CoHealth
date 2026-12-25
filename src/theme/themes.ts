/**
 * JoyoFit themes. Pure data, no React Native imports, so the contrast test can run under bun.
 *
 * A theme is a palette pair (light and dark), radii, a font pair and a type scale for the big numerals.
 * Components never read a theme directly: they go through `useTheme()` / `useColors()` in `./index`.
 *
 * - Classic: the original look. Warm paper canvas, ink-teal primary, Plus Jakarta Sans, large radii.
 *   Light and dark follow the phone. Same family as JoyoRogo design v2: one primary plus data colors
 *   that only tell metrics apart, each with a soft tint (chip and tile background) and a darker
 *   `*Text` shade that passes AA on that tint. Sleep stays indigo, the same as JoyoRogo's "tidur".
 *   The watch hero is an ink "screen" panel in both palettes, so the live numbers read like a watch face.
 * - Sport: Nike Run Club / Strava feel. Always dark, near-black canvas, one volt accent, tight radii,
 *   square-ish controls, Bebas Neue numerals.
 * - Ocean: cool blue-grey canvas and a blue primary, Space Grotesk numerals. Light and dark follow the phone.
 * - AMOLED: pure black canvas (the pixels are off), white primary, Manrope. Always dark.
 * - Neon: night-run. Near-black, hot pink primary, cyan steps, JetBrains Mono numerals. Always dark.
 * - Sunset: dusk plum canvas, orange primary, the watch hero panel is a plum-to-ember gradient. Always dark.
 * - Sogan: batik sogan earth tones (brown, indigo, gold), Fraunces titles. Light and dark follow the phone.
 * - Retro: cream paper and orange, Archivo Black numerals, chunky radii. Always light.
 * - Forest: moss green and bark, Fraunces titles, Archivo numerals. Light and dark follow the phone.
 * - Soft: pastel blush, rounded Nunito, very large radii. Light and dark follow the phone.
 * - Mono: black and white, square corners, JetBrains Mono numerals; only the heart is red. Light and dark follow the phone.
 * - Sakura: blossom pink and deep rose, DM Serif Display titles, Quicksand text, petals in the header. Light and dark follow the phone.
 * - Lavender: pale lilac and plum, Jakarta text, Quicksand titles. Light and dark follow the phone.
 * - Peach: warm peach canvas and a coral primary, Archivo numerals, DM Serif Display titles. Always light.
 * - Rose Gold: warm near-black, blush text, a rose-gold primary and a copper-to-rose watch panel, DM Serif Display titles. Always dark.
 * - Strawberry Milk: milky pink and cream cards, strawberry red, the roundest shapes. Always light.
 * - Matcha Latte: cream-green canvas, matcha primary, Quicksand text, Space Grotesk numerals. Always light.
 * - Titik: off-white and black with greys, one red for what is live, thin outlines instead of filled cards, dotted rings, Doto dot-matrix figures. Light and dark follow the phone.
 *
 * Decorations (`decoration`): Sogan draws a kawung batik, Sakura petals, Forest leaves, Neon track lanes behind the Today header.
 * Titik also draws a dot grid, and its figures and titles are Doto, a dot-matrix face.
 *
 * Contrast (enforced in `themes.test.ts` for every palette of every theme): every `*Text` on its
 * `*Soft` and on `card` is >= 4.5; base data colors on `card` are >= 3 (non-text 3:1); `mutedForeground`
 * is >= 4.5 on background, card and muted; hero text is >= 4.5 on `hero` and on `heroEnd` (the gradient's
 * other end; equal to `hero` for a flat panel).
 *
 * Fonts: every family name here is a font registered at runtime (`./fonts.ts`, expo-font `loadAsync`, files in
 * `assets/fonts`), never by the config plugin, so adding or changing a font stays an OTA update.
 * Android has no weight axis, so each weight is its own family.
 */

export type Tint = 'steps' | 'heart' | 'sleep' | 'workouts' | 'link';

export interface Colors {
  background: string;
  card: string;
  foreground: string;
  muted: string;
  mutedForeground: string;
  hairline: string;
  primary: string;
  primaryForeground: string;
  destructive: string;
  destructiveSoft: string;
  warning: string;
  switchOff: string;
  steps: string;
  stepsSoft: string;
  stepsText: string;
  heart: string;
  heartSoft: string;
  heartText: string;
  sleep: string;
  sleepSoft: string;
  sleepText: string;
  workouts: string;
  workoutsSoft: string;
  workoutsText: string;
  link: string;
  linkSoft: string;
  linkText: string;
  stageDeep: string;
  stageRem: string;
  stageLight: string;
  stageAwake: string;
  hero: string;
  /** The hero panel's other gradient stop (top-left `hero` to bottom-right `heroEnd`); equal to `hero` when the panel is flat. */
  heroEnd: string;
  heroForeground: string;
  heroMuted: string;
  heroTrack: string;
  heroDivider: string;
  heroSteps: string;
  heroHeart: string;
  heroLink: string;
  heroWarn: string;
  /** Route line and highlight on the hero panel and the share card. */
  heroAccent: string;
}

export type Scheme = 'light' | 'dark';

export interface Radii {
  /** Cards, sheets, dialogs. */
  card: number;
  /** Stat tiles, route and photo frames. */
  tile: number;
  input: number;
  /** Buttons, chips and the segmented control. Pill-shaped (999) or squarer. */
  control: number;
  /** The floating tab bar; it is clamped to half its height, so 999 is a full pill. */
  bar: number;
}

/** One size of a big number: the number itself and the small unit that follows it. */
export interface NumeralStyle {
  size: number;
  line: number;
  tracking: number;
  unit: number;
}

/** Every font family the app can register; `fonts.ts` maps each to its file. The union keeps that map complete. */
export const FONT_FAMILY_NAMES = [
  'PlusJakartaSans_500Medium',
  'PlusJakartaSans_600SemiBold',
  'PlusJakartaSans_700Bold',
  'PlusJakartaSans_800ExtraBold',
  'Manrope_500Medium',
  'Manrope_600SemiBold',
  'Manrope_700Bold',
  'Manrope_800ExtraBold',
  'Nunito_500Medium',
  'Nunito_600SemiBold',
  'Nunito_700Bold',
  'Nunito_800ExtraBold',
  'Archivo_500Medium',
  'Archivo_600SemiBold',
  'Archivo_700Bold',
  'Archivo_800ExtraBold',
  'Archivo_900Black',
  'BebasNeue_400Regular',
  'SpaceGrotesk_500Medium',
  'SpaceGrotesk_600SemiBold',
  'SpaceGrotesk_700Bold',
  'JetBrainsMono_800ExtraBold',
  'Fraunces_800ExtraBold',
  'Quicksand_500Medium',
  'Quicksand_600SemiBold',
  'Quicksand_700Bold',
  'DMSerifDisplay_400Regular',
  'Doto_900Black',
] as const;

export type FontFamilyName = (typeof FONT_FAMILY_NAMES)[number];

/**
 * The font pair of a theme. `regular` to `heavy` are the body weights (text, labels, buttons); `numeral` is the face of the
 * big numbers (it must have tabular figures, they sit in live timers) and `headline` the face of page titles.
 */
export interface FontFamilies {
  regular: FontFamilyName;
  medium: FontFamilyName;
  bold: FontFamilyName;
  heavy: FontFamilyName;
  numeral: FontFamilyName;
  headline: FontFamilyName;
}

export interface Typography {
  fonts: FontFamilies;
  /** The metric numeral scale: Today hero, tile figures, section figures, inline figures. */
  numeral: { hero: NumeralStyle; lg: NumeralStyle; md: NumeralStyle; sm: NumeralStyle };
  /** Page titles. */
  title: { size: number; line: number; tracking: number };
}

export type ThemeId =
  | 'classic'
  | 'sport'
  | 'ocean'
  | 'amoled'
  | 'neon'
  | 'sunset'
  | 'sogan'
  | 'retro'
  | 'forest'
  | 'soft'
  | 'mono'
  | 'sakura'
  | 'lavender'
  | 'peach'
  | 'rosegold'
  | 'strawberry'
  | 'matcha'
  | 'titik'
  | 'liquidglass'
  | 'crystalglass'
  | 'huawei';

export type SchemePreference = 'system' | 'light' | 'dark';

/**
 * A motif drawn behind the top-right of the Today header (`decorations.ts` draws it, `ThemeDecoration` renders it). It is faint,
 * scrolls with the header, fades out toward the content and never sits under the watch hero panel.
 */
export type DecorationId = 'kawung' | 'petals' | 'leaves' | 'lanes' | 'dots' | 'glass';

export interface Theme {
  id: ThemeId;
  // Display name and tagline are translated at render: `common:theme.<id>.name` and `.tagline`.
  /** `system` follows the phone's light/dark setting; the others pin it. */
  appearance: 'system' | Scheme;
  palettes: { light: Colors; dark: Colors };
  radius: Radii;
  type: Typography;
  /** Optional header motif; most themes have none. */
  decoration?: DecorationId;
  /** Cards, tiles and grouped lists draw a thin outline (`hairline`) around a canvas-colored fill instead of a filled block. */
  outlined?: true;
  /** Progress rings are drawn as a ring of dots instead of a continuous stroke. */
  dottedRings?: true;
  /** Frosted Liquid/Crystal Glass surfaces: translucent sheen, specular highlight rim, and floating pill chrome. */
  glass?: true;
}

const JAKARTA = {
  w500: 'PlusJakartaSans_500Medium',
  w600: 'PlusJakartaSans_600SemiBold',
  w700: 'PlusJakartaSans_700Bold',
  w800: 'PlusJakartaSans_800ExtraBold',
} as const;

const MANROPE = {
  w500: 'Manrope_500Medium',
  w600: 'Manrope_600SemiBold',
  w700: 'Manrope_700Bold',
  w800: 'Manrope_800ExtraBold',
} as const;

const NUNITO = {
  w500: 'Nunito_500Medium',
  w600: 'Nunito_600SemiBold',
  w700: 'Nunito_700Bold',
  w800: 'Nunito_800ExtraBold',
} as const;

const ARCHIVO = {
  w500: 'Archivo_500Medium',
  w600: 'Archivo_600SemiBold',
  w700: 'Archivo_700Bold',
  w800: 'Archivo_800ExtraBold',
  w900: 'Archivo_900Black',
} as const;

const SPACE_GROTESK = {
  w500: 'SpaceGrotesk_500Medium',
  w600: 'SpaceGrotesk_600SemiBold',
  w700: 'SpaceGrotesk_700Bold',
} as const;

const QUICKSAND = {
  w500: 'Quicksand_500Medium',
  w600: 'Quicksand_600SemiBold',
  w700: 'Quicksand_700Bold',
} as const;

const classicLight: Colors = {
  background: '#F9F6F1',
  card: '#FFFFFF',
  foreground: '#1D1A15',
  muted: '#F0ECE5',
  mutedForeground: '#66635C',
  hairline: 'rgba(29,26,21,0.10)',
  primary: '#0A6580',
  primaryForeground: '#FFFFFF',
  destructive: '#B42318',
  destructiveSoft: '#FDE7E4',
  warning: '#B45309',
  switchOff: '#D6D0C6',
  steps: '#0A6580',
  stepsSoft: '#DCF0F6',
  stepsText: '#07506A',
  heart: '#D12F4D',
  heartSoft: '#FFE4E9',
  heartText: '#A31E39',
  sleep: '#5C69BC',
  sleepSoft: '#E8EDFF',
  sleepText: '#424B8E',
  workouts: '#C2700A',
  workoutsSoft: '#FFEFD6',
  workoutsText: '#8A4E00',
  link: '#177A45',
  linkSoft: '#DFF5E6',
  linkText: '#0F6236',
  stageDeep: '#3F4A9A',
  stageRem: '#8A6BD4',
  stageLight: '#A9B3EA',
  stageAwake: '#E2A03A',
  hero: '#0F2F3A',
  heroEnd: '#0F2F3A',
  heroForeground: '#F2F7F8',
  heroMuted: '#A9C2C9',
  heroTrack: '#24505E',
  heroDivider: 'rgba(242,247,248,0.14)',
  heroSteps: '#5FD3EE',
  heroHeart: '#FF8FA4',
  heroLink: '#6EE7A0',
  heroWarn: '#F5B35A',
  heroAccent: '#F5B35A',
};

const classicDark: Colors = {
  background: '#0D1112',
  card: '#171D1F',
  foreground: '#EEF1F0',
  muted: '#242C2F',
  mutedForeground: '#9BA6A8',
  hairline: 'rgba(238,241,240,0.10)',
  primary: '#58C4DE',
  primaryForeground: '#04222B',
  destructive: '#FF8A80',
  destructiveSoft: '#41201E',
  warning: '#F0A23C',
  switchOff: '#3A4346',
  steps: '#58C4DE',
  stepsSoft: '#12323C',
  stepsText: '#58C4DE',
  heart: '#FF7B93',
  heartSoft: '#42202B',
  heartText: '#FF8FA4',
  sleep: '#8F9BE3',
  sleepSoft: '#262C4A',
  sleepText: '#9AA5E8',
  workouts: '#F0A23C',
  workoutsSoft: '#41300F',
  workoutsText: '#F0A23C',
  link: '#5FD08D',
  linkSoft: '#123324',
  linkText: '#5FD08D',
  stageDeep: '#4B57B5',
  stageRem: '#C09CF5',
  stageLight: '#8F9BE3',
  stageAwake: '#F0A23C',
  hero: '#10303B',
  heroEnd: '#10303B',
  heroForeground: '#F2F7F8',
  heroMuted: '#A9C2C9',
  heroTrack: '#24505E',
  heroDivider: 'rgba(242,247,248,0.14)',
  heroSteps: '#5FD3EE',
  heroHeart: '#FF8FA4',
  heroLink: '#6EE7A0',
  heroWarn: '#F5B35A',
  heroAccent: '#F5B35A',
};

/** Volt on near-black. The volt is the only brand color; data colors are hot and saturated so they pop on black. */
const sportDark: Colors = {
  background: '#0B0B0C',
  card: '#17171A',
  foreground: '#FFFFFF',
  muted: '#242428',
  mutedForeground: '#A3A3AD',
  hairline: 'rgba(255,255,255,0.12)',
  primary: '#D4FF3A',
  primaryForeground: '#0B0B0C',
  destructive: '#FF6B78',
  destructiveSoft: '#3A1519',
  warning: '#FFA040',
  switchOff: '#3A3A41',
  steps: '#D4FF3A',
  stepsSoft: '#252C0B',
  stepsText: '#D4FF3A',
  heart: '#FF4D6A',
  heartSoft: '#3A141E',
  heartText: '#FF8196',
  sleep: '#8F86FF',
  sleepSoft: '#211E48',
  sleepText: '#B3ACFF',
  workouts: '#FF8A1F',
  workoutsSoft: '#3A2008',
  workoutsText: '#FFA550',
  link: '#2EE59D',
  linkSoft: '#0B3324',
  linkText: '#52F0B2',
  stageDeep: '#5B4FE0',
  stageRem: '#C4A8FF',
  stageLight: '#8F86FF',
  stageAwake: '#FF8A1F',
  hero: '#1E2308',
  heroEnd: '#1E2308',
  heroForeground: '#FFFFFF',
  heroMuted: '#B8BFA0',
  heroTrack: '#3A4413',
  heroDivider: 'rgba(255,255,255,0.14)',
  heroSteps: '#D4FF3A',
  heroHeart: '#FF7D92',
  heroLink: '#4DF0A8',
  heroWarn: '#FFA040',
  heroAccent: '#D4FF3A',
};

const oceanLight: Colors = {
  background: '#EFF5FA',
  card: '#FFFFFF',
  foreground: '#0E1B2A',
  muted: '#E3ECF4',
  mutedForeground: '#546579',
  hairline: 'rgba(14,27,42,0.10)',
  primary: '#0B63CE',
  primaryForeground: '#FFFFFF',
  destructive: '#B42318',
  destructiveSoft: '#FDE7E4',
  warning: '#B45309',
  switchOff: '#C9D5E1',
  steps: '#0B63CE',
  stepsSoft: '#DDEBFB',
  stepsText: '#084C9E',
  heart: '#D6304B',
  heartSoft: '#FFE5E9',
  heartText: '#A31F39',
  sleep: '#6757D9',
  sleepSoft: '#ECE9FF',
  sleepText: '#4A3DB0',
  workouts: '#C2700A',
  workoutsSoft: '#FFEFD9',
  workoutsText: '#8A4E00',
  link: '#0C7F60',
  linkSoft: '#DCF4EB',
  linkText: '#086049',
  stageDeep: '#4B3FB8',
  stageRem: '#9A7BE6',
  stageLight: '#B6ACF2',
  stageAwake: '#E2A03A',
  hero: '#0B2A4A',
  heroEnd: '#0B2A4A',
  heroForeground: '#F2F8FF',
  heroMuted: '#A9C4DE',
  heroTrack: '#1F4A73',
  heroDivider: 'rgba(242,248,255,0.14)',
  heroSteps: '#6CC4FF',
  heroHeart: '#FF9BAC',
  heroLink: '#6EE7B7',
  heroWarn: '#FFC266',
  heroAccent: '#6CC4FF',
};

const oceanDark: Colors = {
  background: '#08121D',
  card: '#102030',
  foreground: '#E8F1FA',
  muted: '#1A2D42',
  mutedForeground: '#8FA7BE',
  hairline: 'rgba(232,241,250,0.10)',
  primary: '#5AB0FF',
  primaryForeground: '#04192E',
  destructive: '#FF8A80',
  destructiveSoft: '#41201E',
  warning: '#F0A23C',
  switchOff: '#33475C',
  steps: '#5AB0FF',
  stepsSoft: '#112F4C',
  stepsText: '#7CC2FF',
  heart: '#FF7B93',
  heartSoft: '#42202B',
  heartText: '#FF8FA4',
  sleep: '#9A8DFF',
  sleepSoft: '#262551',
  sleepText: '#AFA5FF',
  workouts: '#F0A23C',
  workoutsSoft: '#41300F',
  workoutsText: '#F0A23C',
  link: '#4FD6A8',
  linkSoft: '#0F3329',
  linkText: '#4FD6A8',
  stageDeep: '#5A4FD0',
  stageRem: '#BBA2F7',
  stageLight: '#9A8DFF',
  stageAwake: '#F0A23C',
  hero: '#0F2D4A',
  heroEnd: '#0F2D4A',
  heroForeground: '#F2F8FF',
  heroMuted: '#A9C4DE',
  heroTrack: '#1F4A73',
  heroDivider: 'rgba(242,248,255,0.14)',
  heroSteps: '#6CC4FF',
  heroHeart: '#FF9BAC',
  heroLink: '#6EE7B7',
  heroWarn: '#FFC266',
  heroAccent: '#6CC4FF',
};

const amoledDark: Colors = {
  background: '#000000',
  card: '#0C0C0E',
  foreground: '#FFFFFF',
  muted: '#1B1B1E',
  mutedForeground: '#9A9AA3',
  hairline: 'rgba(255,255,255,0.12)',
  primary: '#FFFFFF',
  primaryForeground: '#000000',
  destructive: '#FF6B6B',
  destructiveSoft: '#331B1D',
  warning: '#FFA03A',
  switchOff: '#3A3A3F',
  steps: '#4CCBFF',
  stepsSoft: '#172C37',
  stepsText: '#4CCBFF',
  heart: '#FF5577',
  heartSoft: '#351820',
  heartText: '#FF5577',
  sleep: '#9A8CFF',
  sleepSoft: '#242237',
  sleepText: '#9A8CFF',
  workouts: '#FFA03A',
  workoutsSoft: '#352515',
  workoutsText: '#FFA03A',
  link: '#35DB92',
  linkSoft: '#132F24',
  linkText: '#35DB92',
  stageDeep: '#5B4FE0',
  stageRem: '#C4A8FF',
  stageLight: '#8F86FF',
  stageAwake: '#FFA03A',
  hero: '#141417',
  heroEnd: '#141417',
  heroForeground: '#FFFFFF',
  heroMuted: '#A8A8B2',
  heroTrack: '#2E2E34',
  heroDivider: 'rgba(255,255,255,0.14)',
  heroSteps: '#5BD2FF',
  heroHeart: '#FF7C96',
  heroLink: '#4DE6A3',
  heroWarn: '#FFB454',
  heroAccent: '#FFB454',
};

/** Pure AMOLED dark palette from the Huawei Health Design System (#000000 canvas, #1F1F1F cards, #F96928 primary). */
const huaweiLight: Colors = {
  background: '#F2F2F7',
  card: '#FFFFFF',
  foreground: '#111114',
  muted: '#E5E5EA',
  mutedForeground: '#52525B',
  hairline: 'rgba(17,17,20,0.10)',
  primary: '#C2410C',
  primaryForeground: '#FFFFFF',
  destructive: '#B91C1C',
  destructiveSoft: '#FEE4E2',
  warning: '#92400E',
  switchOff: '#D1D1D6',
  steps: '#C2410C',
  stepsSoft: '#FFF0E8',
  stepsText: '#9A3412',
  heart: '#BE123C',
  heartSoft: '#FFE6EC',
  heartText: '#9F1239',
  sleep: '#5B4FE0',
  sleepSoft: '#ECEAFF',
  sleepText: '#4338CA',
  workouts: '#047857',
  workoutsSoft: '#E3F6F1',
  workoutsText: '#065F46',
  link: '#0A66C2',
  linkSoft: '#E6F0FB',
  linkText: '#084D94',
  stageDeep: '#4B41C6',
  stageRem: '#9B75E8',
  stageLight: '#7A68E8',
  stageAwake: '#B45309',
  hero: '#FFFFFF',
  heroEnd: '#F7F7FA',
  heroForeground: '#111114',
  heroMuted: '#52525B',
  heroTrack: '#D4D4DC',
  heroDivider: 'rgba(17,17,20,0.10)',
  heroSteps: '#9A3412',
  heroHeart: '#9F1239',
  heroLink: '#065F46',
  heroWarn: '#92400E',
  heroAccent: '#9A3412',
};

const huaweiDark: Colors = {
  background: '#000000',
  card: '#1F1F1F',
  foreground: '#F5F5F7',
  muted: '#141414',
  mutedForeground: '#A1A1A6',
  hairline: '#2C2C2E',
  primary: '#F96928',
  primaryForeground: '#000000',
  destructive: '#FF5A52',
  destructiveSoft: '#2E1618',
  warning: '#FFB800',
  switchOff: '#3A3A3C',
  steps: '#F96928',
  stepsSoft: '#351A0D',
  stepsText: '#FF874F',
  heart: '#FF3B6B',
  heartSoft: '#35141E',
  heartText: '#FF6D90',
  sleep: '#8B74FF',
  sleepSoft: '#201B38',
  sleepText: '#A493FF',
  workouts: '#00C49A',
  workoutsSoft: '#0C2E26',
  workoutsText: '#2CE0B5',
  link: '#3E9BFF',
  linkSoft: '#12263C',
  linkText: '#66B2FF',
  stageDeep: '#5B4FE0',
  stageRem: '#C4A8FF',
  stageLight: '#8B74FF',
  stageAwake: '#FFB800',
  hero: '#141414',
  heroEnd: '#1F1F1F',
  heroForeground: '#F5F5F7',
  heroMuted: '#A1A1A6',
  heroTrack: '#3A3A3C',
  heroDivider: 'rgba(255,255,255,0.12)',
  heroSteps: '#FF874F',
  heroHeart: '#FF6D90',
  heroLink: '#2CE0B5',
  heroWarn: '#FFB800',
  heroAccent: '#FF874F',
};

const soganLight: Colors = {
  background: '#F2E8D5',
  card: '#FBF6EA',
  foreground: '#2A1B0E',
  muted: '#E8DAC0',
  mutedForeground: '#6B5238',
  hairline: 'rgba(42,27,14,0.10)',
  primary: '#7B3F14',
  primaryForeground: '#FFFFFF',
  destructive: '#A12A1C',
  destructiveSoft: '#EED9CD',
  warning: '#A15A00',
  switchOff: '#CDB994',
  steps: '#7B3F14',
  stepsSoft: '#EADECE',
  stepsText: '#7B3F14',
  heart: '#B3283F',
  heartSoft: '#F2DBD4',
  heartText: '#B3283F',
  sleep: '#4F5BA6',
  sleepSoft: '#E5E2E1',
  sleepText: '#4F5BA6',
  workouts: '#B8700F',
  workoutsSoft: '#F2E5CE',
  workoutsText: '#91580C',
  link: '#3F7A3A',
  linkSoft: '#E3E6D3',
  linkText: '#396F35',
  stageDeep: '#3F4A8F',
  stageRem: '#8A6BC0',
  stageLight: '#A9B0DC',
  stageAwake: '#D99A2B',
  hero: '#3B2412',
  heroEnd: '#3B2412',
  heroForeground: '#FBF1DF',
  heroMuted: '#CDB594',
  heroTrack: '#5A3A20',
  heroDivider: 'rgba(251,241,223,0.14)',
  heroSteps: '#E8B04A',
  heroHeart: '#F29AA6',
  heroLink: '#9FD38F',
  heroWarn: '#F0B35A',
  heroAccent: '#E8B04A',
};

const soganDark: Colors = {
  background: '#1B120B',
  card: '#261A10',
  foreground: '#F3E7D3',
  muted: '#33241A',
  mutedForeground: '#B8A184',
  hairline: 'rgba(243,231,211,0.12)',
  primary: '#E3A25B',
  primaryForeground: '#2A1700',
  destructive: '#FF8A7A',
  destructiveSoft: '#492C21',
  warning: '#E8B04A',
  switchOff: '#4A3828',
  steps: '#E3A25B',
  stepsSoft: '#46311D',
  stepsText: '#E3A25B',
  heart: '#F07A8A',
  heartSoft: '#482A25',
  heartText: '#F07A8A',
  sleep: '#9AA5E8',
  sleepSoft: '#3A3235',
  sleepText: '#9AA5E8',
  workouts: '#E8B04A',
  workoutsSoft: '#47341A',
  workoutsText: '#E8B04A',
  link: '#8CC77F',
  linkSoft: '#373723',
  linkText: '#8CC77F',
  stageDeep: '#4B57B5',
  stageRem: '#B79BE0',
  stageLight: '#8F9BE3',
  stageAwake: '#E8B04A',
  hero: '#3A2514',
  heroEnd: '#3A2514',
  heroForeground: '#FBF1DF',
  heroMuted: '#CDB594',
  heroTrack: '#5A3A20',
  heroDivider: 'rgba(251,241,223,0.14)',
  heroSteps: '#E8B04A',
  heroHeart: '#F29AA6',
  heroLink: '#9FD38F',
  heroWarn: '#F0B35A',
  heroAccent: '#E8B04A',
};

const neonDark: Colors = {
  background: '#07070E',
  card: '#12121C',
  foreground: '#F5F5FF',
  muted: '#1D1D2B',
  mutedForeground: '#9C9CB8',
  hairline: 'rgba(245,245,255,0.12)',
  primary: '#FF2E97',
  primaryForeground: '#0B0B0C',
  destructive: '#FF6B7A',
  destructiveSoft: '#38202B',
  warning: '#FFB020',
  switchOff: '#383850',
  steps: '#19E8F5',
  stepsSoft: '#133641',
  stepsText: '#19E8F5',
  heart: '#FF4D6D',
  heartSoft: '#3A1C2A',
  heartText: '#FF4D6D',
  sleep: '#A78BFF',
  sleepSoft: '#2B2743',
  sleepText: '#A78BFF',
  workouts: '#FFB020',
  workoutsSoft: '#3A2D1D',
  workoutsText: '#FFB020',
  link: '#39F58A',
  linkSoft: '#19392F',
  linkText: '#39F58A',
  stageDeep: '#6A4FE8',
  stageRem: '#C9A8FF',
  stageLight: '#8F86FF',
  stageAwake: '#FFB020',
  hero: '#1A0F2E',
  heroEnd: '#1A0F2E',
  heroForeground: '#FFFFFF',
  heroMuted: '#B9B2D6',
  heroTrack: '#38285C',
  heroDivider: 'rgba(255,255,255,0.14)',
  heroSteps: '#3DF0FF',
  heroHeart: '#FF7C94',
  heroLink: '#5BF7A2',
  heroWarn: '#FFC24D',
  heroAccent: '#FF5AAE',
};

const softLight: Colors = {
  background: '#FAF3EE',
  card: '#FFFFFF',
  foreground: '#2E2430',
  muted: '#F2E7E8',
  mutedForeground: '#6E6378',
  hairline: 'rgba(46,36,48,0.10)',
  primary: '#C45A7C',
  primaryForeground: '#000000',
  destructive: '#B3261E',
  destructiveSoft: '#F4E1E0',
  warning: '#B25E09',
  switchOff: '#DACFD3',
  steps: '#3895A3',
  stepsSoft: '#E5F2F4',
  stepsText: '#2B717C',
  heart: '#E0566F',
  heartSoft: '#FBE9EC',
  heartText: '#B14458',
  sleep: '#8470D6',
  sleepSoft: '#EFECFA',
  sleepText: '#6C5CAF',
  workouts: '#BA7E30',
  workoutsSoft: '#FBF2E5',
  workoutsText: '#936426',
  link: '#509661',
  linkSoft: '#EAF4EC',
  linkText: '#3F764D',
  stageDeep: '#7C68D0',
  stageRem: '#B9A5EE',
  stageLight: '#CFC4F5',
  stageAwake: '#EDB05C',
  hero: '#4A3550',
  heroEnd: '#4A3550',
  heroForeground: '#FFF6F8',
  heroMuted: '#D9C6DC',
  heroTrack: '#6A4F72',
  heroDivider: 'rgba(255,246,248,0.14)',
  heroSteps: '#8FDDE8',
  heroHeart: '#FFA3B5',
  heroLink: '#A5E2B4',
  heroWarn: '#FFC878',
  heroAccent: '#FFB3C6',
};

const softDark: Colors = {
  background: '#1F1A24',
  card: '#2A2330',
  foreground: '#F6EEF4',
  muted: '#383040',
  mutedForeground: '#B6A9BE',
  hairline: 'rgba(246,238,244,0.12)',
  primary: '#F29AB5',
  primaryForeground: '#3A1424',
  destructive: '#FF9A92',
  destructiveSoft: '#4C3640',
  warning: '#F0B060',
  switchOff: '#4E4458',
  steps: '#7FD1DD',
  stepsSoft: '#38414D',
  stepsText: '#7FD1DD',
  heart: '#FF8CA3',
  heartSoft: '#4E3544',
  heartText: '#FF8CA3',
  sleep: '#B6A6F2',
  sleepSoft: '#423951',
  sleepText: '#B6A6F2',
  workouts: '#F2B766',
  workoutsSoft: '#4C3C39',
  workoutsText: '#F2B766',
  link: '#8FD3A0',
  linkSoft: '#3B4143',
  linkText: '#8FD3A0',
  stageDeep: '#7C68D0',
  stageRem: '#C9B8F5',
  stageLight: '#A99AE8',
  stageAwake: '#F2B766',
  hero: '#3A2D44',
  heroEnd: '#3A2D44',
  heroForeground: '#FFF6F8',
  heroMuted: '#D9C6DC',
  heroTrack: '#5A4A66',
  heroDivider: 'rgba(255,246,248,0.14)',
  heroSteps: '#8FDDE8',
  heroHeart: '#FFA3B5',
  heroLink: '#A5E2B4',
  heroWarn: '#FFC878',
  heroAccent: '#FFB3C6',
};

const monoLight: Colors = {
  background: '#FFFFFF',
  card: '#F4F4F4',
  foreground: '#000000',
  muted: '#E4E4E4',
  mutedForeground: '#4A4A4A',
  hairline: 'rgba(0,0,0,0.28)',
  primary: '#000000',
  primaryForeground: '#FFFFFF',
  destructive: '#BE0000',
  destructiveSoft: '#EDD2D2',
  warning: '#6B4A00',
  switchOff: '#B8B8B8',
  steps: '#111111',
  stepsSoft: '#D6D6D6',
  stepsText: '#111111',
  heart: '#D40000',
  heartSoft: '#F0D4D4',
  heartText: '#C10000',
  sleep: '#4A4A4A',
  sleepSoft: '#DEDEDE',
  sleepText: '#4A4A4A',
  workouts: '#6E6E6E',
  workoutsSoft: '#E3E3E3',
  workoutsText: '#646464',
  link: '#2B2B2B',
  linkSoft: '#DADADA',
  linkText: '#2B2B2B',
  stageDeep: '#1A1A1A',
  stageRem: '#6A6A6A',
  stageLight: '#A8A8A8',
  stageAwake: '#D40000',
  hero: '#000000',
  heroEnd: '#000000',
  heroForeground: '#FFFFFF',
  heroMuted: '#BDBDBD',
  heroTrack: '#3A3A3A',
  heroDivider: 'rgba(255,255,255,0.14)',
  heroSteps: '#FFFFFF',
  heroHeart: '#FF6060',
  heroLink: '#E0E0E0',
  heroWarn: '#D9D9D9',
  heroAccent: '#FFFFFF',
};

const monoDark: Colors = {
  background: '#000000',
  card: '#111111',
  foreground: '#FFFFFF',
  muted: '#222222',
  mutedForeground: '#B5B5B5',
  hairline: 'rgba(255,255,255,0.30)',
  primary: '#FFFFFF',
  primaryForeground: '#000000',
  destructive: '#FF5050',
  destructiveSoft: '#371B1B',
  warning: '#D9D9D9',
  switchOff: '#4A4A4A',
  steps: '#FFFFFF',
  stepsSoft: '#393939',
  stepsText: '#FFFFFF',
  heart: '#FF4040',
  heartSoft: '#391919',
  heartText: '#FF4646',
  sleep: '#BDBDBD',
  sleepSoft: '#2E2E2E',
  sleepText: '#BDBDBD',
  workouts: '#8F8F8F',
  workoutsSoft: '#262626',
  workoutsText: '#8F8F8F',
  link: '#D9D9D9',
  linkSoft: '#333333',
  linkText: '#D9D9D9',
  stageDeep: '#8A8A8A',
  stageRem: '#D0D0D0',
  stageLight: '#5A5A5A',
  stageAwake: '#FF4040',
  hero: '#1C1C1C',
  heroEnd: '#1C1C1C',
  heroForeground: '#FFFFFF',
  heroMuted: '#BDBDBD',
  heroTrack: '#444444',
  heroDivider: 'rgba(255,255,255,0.14)',
  heroSteps: '#FFFFFF',
  heroHeart: '#FF6060',
  heroLink: '#E0E0E0',
  heroWarn: '#D9D9D9',
  heroAccent: '#FFFFFF',
};

const retroLight: Colors = {
  background: '#F6EAD3',
  card: '#FFF8E8',
  foreground: '#2B1A12',
  muted: '#EBDCBF',
  mutedForeground: '#6A5642',
  hairline: 'rgba(43,26,18,0.10)',
  primary: '#E4572E',
  primaryForeground: '#2B1A12',
  destructive: '#B3261E',
  destructiveSoft: '#F4DBCC',
  warning: '#A15A00',
  switchOff: '#D2C2A2',
  steps: '#D9531E',
  stepsSoft: '#FAE3CE',
  stepsText: '#AB4218',
  heart: '#C2253F',
  heartSoft: '#F7DDD2',
  heartText: '#BC243D',
  sleep: '#2E5E8C',
  sleepSoft: '#E4E4DC',
  sleepText: '#2E5E8C',
  workouts: '#B1790A',
  workoutsSoft: '#F8EACB',
  workoutsText: '#8C6008',
  link: '#3F7D4E',
  linkSoft: '#E6E8D4',
  linkText: '#376E45',
  stageDeep: '#244A70',
  stageRem: '#7E9FC4',
  stageLight: '#AFC4DB',
  stageAwake: '#E8A317',
  hero: '#2B1A12',
  heroEnd: '#2B1A12',
  heroForeground: '#FFF1D6',
  heroMuted: '#D3BFA0',
  heroTrack: '#4F3526',
  heroDivider: 'rgba(255,241,214,0.14)',
  heroSteps: '#FF8A5C',
  heroHeart: '#FF8FA0',
  heroLink: '#8FD3A0',
  heroWarn: '#F2B84A',
  heroAccent: '#F2A33A',
};

const forestLight: Colors = {
  background: '#EEF3EA',
  card: '#FFFFFF',
  foreground: '#13241A',
  muted: '#E0E9DB',
  mutedForeground: '#4F6355',
  hairline: 'rgba(19,36,26,0.10)',
  primary: '#1F6B3E',
  primaryForeground: '#FFFFFF',
  destructive: '#B3261E',
  destructiveSoft: '#F4E1E0',
  warning: '#A15A00',
  switchOff: '#C5D3C2',
  steps: '#1F6B3E',
  stepsSoft: '#E2ECE6',
  stepsText: '#1F6B3E',
  heart: '#C0392B',
  heartSoft: '#F7E5E3',
  heartText: '#BA372A',
  sleep: '#4B5FA8',
  sleepSoft: '#E8EAF4',
  sleepText: '#4B5FA8',
  workouts: '#B8730E',
  workoutsSoft: '#F6EDE0',
  workoutsText: '#975E0B',
  link: '#0F7B7B',
  linkSoft: '#E0EEEE',
  linkText: '#0E7474',
  stageDeep: '#3F4F9A',
  stageRem: '#8A7BCB',
  stageLight: '#A9B4E0',
  stageAwake: '#DA9A2B',
  hero: '#123222',
  heroEnd: '#123222',
  heroForeground: '#EAF5EC',
  heroMuted: '#A9C7B3',
  heroTrack: '#2A5640',
  heroDivider: 'rgba(234,245,236,0.14)',
  heroSteps: '#7EDCA0',
  heroHeart: '#FF9A8C',
  heroLink: '#7FE0D6',
  heroWarn: '#F0B35A',
  heroAccent: '#C6F06A',
};

const forestDark: Colors = {
  background: '#0C1610',
  card: '#14231A',
  foreground: '#E6F0E6',
  muted: '#1E3326',
  mutedForeground: '#94AD9C',
  hairline: 'rgba(230,240,230,0.12)',
  primary: '#6FD08C',
  primaryForeground: '#062410',
  destructive: '#FF9A8C',
  destructiveSoft: '#3A362C',
  warning: '#F0B060',
  switchOff: '#35503E',
  steps: '#6FD08C',
  stepsSoft: '#23402D',
  stepsText: '#6FD08C',
  heart: '#FF8A7A',
  heartSoft: '#3C352A',
  heartText: '#FF8A7A',
  sleep: '#9AA8EA',
  sleepSoft: '#2B3A3D',
  sleepText: '#9AA8EA',
  workouts: '#E8B04A',
  workoutsSoft: '#383B22',
  workoutsText: '#E8B04A',
  link: '#5ED6CC',
  linkSoft: '#214138',
  linkText: '#5ED6CC',
  stageDeep: '#4B5BB5',
  stageRem: '#B79BE0',
  stageLight: '#8F9BE3',
  stageAwake: '#E8B04A',
  hero: '#153A26',
  heroEnd: '#153A26',
  heroForeground: '#EAF5EC',
  heroMuted: '#A9C7B3',
  heroTrack: '#2A5640',
  heroDivider: 'rgba(234,245,236,0.14)',
  heroSteps: '#7EDCA0',
  heroHeart: '#FF9A8C',
  heroLink: '#7FE0D6',
  heroWarn: '#F0B35A',
  heroAccent: '#C6F06A',
};

const sunsetDark: Colors = {
  background: '#1A0F12',
  card: '#27171B',
  foreground: '#FFF1EA',
  muted: '#36212A',
  mutedForeground: '#C4A6A8',
  hairline: 'rgba(255,241,234,0.12)',
  primary: '#FF8A4C',
  primaryForeground: '#2A0E00',
  destructive: '#FF8A80',
  destructiveSoft: '#4A292B',
  warning: '#FFB454',
  switchOff: '#523842',
  steps: '#FF8A4C',
  stepsSoft: '#4C2B23',
  stepsText: '#FF8A4C',
  heart: '#FF5C7A',
  heartSoft: '#4C232B',
  heartText: '#FF6682',
  sleep: '#B3A0F0',
  sleepSoft: '#3F2E3F',
  sleepText: '#B3A0F0',
  workouts: '#FFC04D',
  workoutsSoft: '#4C3424',
  workoutsText: '#FFC04D',
  link: '#58D6A4',
  linkSoft: '#2F3732',
  linkText: '#58D6A4',
  stageDeep: '#6B4FD8',
  stageRem: '#D2A8F2',
  stageLight: '#A08FE8',
  stageAwake: '#FFB454',
  hero: '#7A1A44',
  heroEnd: '#9A3412',
  heroForeground: '#FFFDFB',
  heroMuted: '#FFE0D0',
  heroTrack: '#E0764A',
  heroDivider: 'rgba(255,253,251,0.14)',
  heroSteps: '#FFE0A8',
  heroHeart: '#FFD0DA',
  heroLink: '#C6F5DD',
  heroWarn: '#FFE29A',
  heroAccent: '#FFF0B8',
};

/** Sakura: blossom-pink canvas and a deep rose primary; dark is cherry-bark plum with a petal-pink primary. */
const sakuraLight: Colors = {
  background: '#FFF3F6',
  card: '#FFFFFF',
  foreground: '#3B2029',
  muted: '#FBE4EA',
  mutedForeground: '#7B5562',
  hairline: 'rgba(59,32,41,0.1)',
  primary: '#A8305E',
  primaryForeground: '#FFFFFF',
  destructive: '#B3261E',
  destructiveSoft: '#FBE3E1',
  warning: '#B25E09',
  switchOff: '#E6CDD4',
  steps: '#A8305E',
  stepsSoft: '#FCE4EC',
  stepsText: '#A8305E',
  heart: '#DB4437',
  heartSoft: '#FFE6E2',
  heartText: '#B8392E',
  sleep: '#7A68C8',
  sleepSoft: '#ECE8FA',
  sleepText: '#6959AC',
  workouts: '#C0781B',
  workoutsSoft: '#FFF0D9',
  workoutsText: '#965E15',
  link: '#3F8F62',
  linkSoft: '#E1F4E8',
  linkText: '#347550',
  stageDeep: '#6A58BE',
  stageRem: '#A98BE0',
  stageLight: '#C9BCF0',
  stageAwake: '#EDA64A',
  hero: '#4A1F33',
  heroEnd: '#4A1F33',
  heroForeground: '#FFF4F7',
  heroMuted: '#E3C3CF',
  heroTrack: '#6E3A52',
  heroDivider: 'rgba(255,244,247,0.14)',
  heroSteps: '#FF9DBB',
  heroHeart: '#FFA3A8',
  heroLink: '#9FE0B3',
  heroWarn: '#FFC878',
  heroAccent: '#FFB3C9',
};

const sakuraDark: Colors = {
  background: '#1C1116',
  card: '#281A21',
  foreground: '#FBEAF0',
  muted: '#36242D',
  mutedForeground: '#C2A3B0',
  hairline: 'rgba(251,234,240,0.12)',
  primary: '#F59AB8',
  primaryForeground: '#3A0F20',
  destructive: '#FF9A92',
  destructiveSoft: '#4A2A2E',
  warning: '#F0B060',
  switchOff: '#52384A',
  steps: '#F59AB8',
  stepsSoft: '#4A2837',
  stepsText: '#F59AB8',
  heart: '#FF8A7A',
  heartSoft: '#4C2A28',
  heartText: '#FF8A7A',
  sleep: '#B3A6F2',
  sleepSoft: '#3F3452',
  sleepText: '#B3A6F2',
  workouts: '#F2B766',
  workoutsSoft: '#4A3A2A',
  workoutsText: '#F2B766',
  link: '#8FD3A0',
  linkSoft: '#2F4037',
  linkText: '#8FD3A0',
  stageDeep: '#6A58BE',
  stageRem: '#C9B8F5',
  stageLight: '#A99AE8',
  stageAwake: '#F2B766',
  hero: '#3E1B2D',
  heroEnd: '#3E1B2D',
  heroForeground: '#FFF4F7',
  heroMuted: '#E3C3CF',
  heroTrack: '#5E3248',
  heroDivider: 'rgba(255,244,247,0.14)',
  heroSteps: '#FF9DBB',
  heroHeart: '#FFA3A8',
  heroLink: '#9FE0B3',
  heroWarn: '#FFC878',
  heroAccent: '#FFB3C9',
};

/** Lavender: pale lilac canvas, plum primary; dark is night violet with a soft lilac primary. */
const lavenderLight: Colors = {
  background: '#F6F3FC',
  card: '#FFFFFF',
  foreground: '#261D3A',
  muted: '#ECE6F8',
  mutedForeground: '#62587E',
  hairline: 'rgba(38,29,58,0.1)',
  primary: '#6E3FA3',
  primaryForeground: '#FFFFFF',
  destructive: '#B3261E',
  destructiveSoft: '#F6E2E4',
  warning: '#A85A08',
  switchOff: '#D5CCE6',
  steps: '#6E3FA3',
  stepsSoft: '#EEE6F8',
  stepsText: '#6E3FA3',
  heart: '#D63A66',
  heartSoft: '#FFE4EB',
  heartText: '#B83258',
  sleep: '#4F6BD6',
  sleepSoft: '#E4EAFC',
  sleepText: '#4760C1',
  workouts: '#C37819',
  workoutsSoft: '#FFF0D9',
  workoutsText: '#985E14',
  link: '#2F8F68',
  linkSoft: '#DFF4EA',
  linkText: '#277555',
  stageDeep: '#4F5BBE',
  stageRem: '#9A78D8',
  stageLight: '#BFB3EE',
  stageAwake: '#E9A24A',
  hero: '#2E1F4D',
  heroEnd: '#2E1F4D',
  heroForeground: '#F8F4FF',
  heroMuted: '#CDC0E6',
  heroTrack: '#4C3A75',
  heroDivider: 'rgba(248,244,255,0.14)',
  heroSteps: '#C6A8FF',
  heroHeart: '#FF9DB6',
  heroLink: '#9FE0BE',
  heroWarn: '#FFC878',
  heroAccent: '#D9C2FF',
};

const lavenderDark: Colors = {
  background: '#17121F',
  card: '#211A2E',
  foreground: '#F0EAFB',
  muted: '#2E2540',
  mutedForeground: '#B2A6CC',
  hairline: 'rgba(240,234,251,0.12)',
  primary: '#B99BF0',
  primaryForeground: '#1F0E3C',
  destructive: '#FF9A92',
  destructiveSoft: '#472A38',
  warning: '#F0B060',
  switchOff: '#463A60',
  steps: '#B99BF0',
  stepsSoft: '#3A2D55',
  stepsText: '#B99BF0',
  heart: '#FF86A6',
  heartSoft: '#4A2A3C',
  heartText: '#FF86A6',
  sleep: '#8FA6F5',
  sleepSoft: '#2D3558',
  sleepText: '#8FA6F5',
  workouts: '#F2B766',
  workoutsSoft: '#463A2C',
  workoutsText: '#F2B766',
  link: '#7FD3AE',
  linkSoft: '#27403A',
  linkText: '#7FD3AE',
  stageDeep: '#5560C8',
  stageRem: '#B79BF0',
  stageLight: '#8FA6F5',
  stageAwake: '#F2B766',
  hero: '#2A1D44',
  heroEnd: '#2A1D44',
  heroForeground: '#F8F4FF',
  heroMuted: '#CDC0E6',
  heroTrack: '#46356B',
  heroDivider: 'rgba(248,244,255,0.14)',
  heroSteps: '#C6A8FF',
  heroHeart: '#FF9DB6',
  heroLink: '#9FE0BE',
  heroWarn: '#FFC878',
  heroAccent: '#D9C2FF',
};

/** Peach: warm peach canvas and a coral primary. Always light. */
const peachLight: Colors = {
  background: '#FFF1E8',
  card: '#FFFFFF',
  foreground: '#3A2217',
  muted: '#FCE2D2',
  mutedForeground: '#7A5744',
  hairline: 'rgba(58,34,23,0.1)',
  primary: '#C8402A',
  primaryForeground: '#FFFFFF',
  destructive: '#AD2418',
  destructiveSoft: '#FBE1DA',
  warning: '#A85A08',
  switchOff: '#E8D2C4',
  steps: '#C8402A',
  stepsSoft: '#FFE6DE',
  stepsText: '#B83B27',
  heart: '#D12F70',
  heartSoft: '#FFE4EE',
  heartText: '#BC2A65',
  sleep: '#5E64C4',
  sleepSoft: '#E8E9FB',
  sleepText: '#585EB8',
  workouts: '#B87400',
  workoutsSoft: '#FFEFD0',
  workoutsText: '#935D00',
  link: '#2E8B63',
  linkSoft: '#DFF3E8',
  linkText: '#277553',
  stageDeep: '#4F55B5',
  stageRem: '#9A7ED8',
  stageLight: '#BDB4EC',
  stageAwake: '#E9A03A',
  hero: '#4B2419',
  heroEnd: '#4B2419',
  heroForeground: '#FFF4EC',
  heroMuted: '#E6C7B5',
  heroTrack: '#6F3B2B',
  heroDivider: 'rgba(255,244,236,0.14)',
  heroSteps: '#FFA58F',
  heroHeart: '#FF9DB8',
  heroLink: '#9FE0B3',
  heroWarn: '#FFCB7A',
  heroAccent: '#FFC09A',
};

/** Rose Gold: warm near-black with blush text, a rose-gold primary and a metallic copper-to-rose hero panel. Always dark. */
const roseGoldDark: Colors = {
  background: '#1A1213',
  card: '#271A1C',
  foreground: '#FBEEE8',
  muted: '#352529',
  mutedForeground: '#C4A8A4',
  hairline: 'rgba(251,238,232,0.12)',
  primary: '#E8A598',
  primaryForeground: '#2E120D',
  destructive: '#FF9A8C',
  destructiveSoft: '#4A2B2A',
  warning: '#E7B567',
  switchOff: '#4E3A3C',
  steps: '#E8A598',
  stepsSoft: '#47292A',
  stepsText: '#E8A598',
  heart: '#FF7C93',
  heartSoft: '#4C2630',
  heartText: '#FF7C93',
  sleep: '#B3ADF0',
  sleepSoft: '#3A3250',
  sleepText: '#B3ADF0',
  workouts: '#E7B567',
  workoutsSoft: '#463620',
  workoutsText: '#E7B567',
  link: '#8DCFA0',
  linkSoft: '#2D3F33',
  linkText: '#8DCFA0',
  stageDeep: '#6A62C0',
  stageRem: '#C9B8F0',
  stageLight: '#A39AE6',
  stageAwake: '#E7B567',
  hero: '#46282B',
  heroEnd: '#6E4640',
  heroForeground: '#FFF3EC',
  heroMuted: '#EAC9BE',
  heroTrack: '#A0706A',
  heroDivider: 'rgba(255,243,236,0.14)',
  heroSteps: '#F5B8AB',
  heroHeart: '#FFB2BE',
  heroLink: '#A5E2B4',
  heroWarn: '#F7CF8A',
  heroAccent: '#F7D2B5',
};

/** Strawberry Milk: milky pink canvas, cream cards and a strawberry-red primary. Always light. */
const strawberryLight: Colors = {
  background: '#FFEFEF',
  card: '#FFFAF2',
  foreground: '#4A2430',
  muted: '#FDE0E2',
  mutedForeground: '#85555F',
  hairline: 'rgba(74,36,48,0.1)',
  primary: '#C8283F',
  primaryForeground: '#FFFFFF',
  destructive: '#A82218',
  destructiveSoft: '#FBE0DC',
  warning: '#A85A08',
  switchOff: '#EBCFCF',
  steps: '#C8283F',
  stepsSoft: '#FFE3E5',
  stepsText: '#C0263C',
  heart: '#D63384',
  heartSoft: '#FFE4F0',
  heartText: '#B82C72',
  sleep: '#7061C8',
  sleepSoft: '#EBE8FA',
  sleepText: '#6759B8',
  workouts: '#C27614',
  workoutsSoft: '#FFEFD3',
  workoutsText: '#975C10',
  link: '#3C8D5C',
  linkSoft: '#E1F3E7',
  linkText: '#32764D',
  stageDeep: '#5E52BC',
  stageRem: '#A488DE',
  stageLight: '#C7BAEF',
  stageAwake: '#EDA24A',
  hero: '#5A2230',
  heroEnd: '#5A2230',
  heroForeground: '#FFF6F2',
  heroMuted: '#EBC6C8',
  heroTrack: '#7E3A4A',
  heroDivider: 'rgba(255,246,242,0.14)',
  heroSteps: '#FF9DA8',
  heroHeart: '#FFA3C6',
  heroLink: '#A0E2B6',
  heroWarn: '#FFCC7E',
  heroAccent: '#FFC4A8',
};

/**
 * Titik: off-white and near-black with greys for everything, one red (the primary, the heart and the awake stage) for what is live.
 * Cards are the canvas with a thin outline. Light and dark follow the phone.
 */
const titikLight: Colors = {
  background: '#F2F2F0',
  card: '#F8F8F6',
  foreground: '#0A0A0A',
  muted: '#E4E4E1',
  mutedForeground: '#55555A',
  hairline: 'rgba(10,10,10,0.3)',
  primary: '#D71921',
  primaryForeground: '#FFFFFF',
  destructive: '#BF1119',
  destructiveSoft: '#F0DCDC',
  warning: '#4A4A4A',
  switchOff: '#B5B5B2',
  steps: '#0A0A0A',
  stepsSoft: '#E4E4E1',
  stepsText: '#0A0A0A',
  heart: '#D71921',
  heartSoft: '#F0DCDC',
  heartText: '#BF1119',
  sleep: '#4A4A4A',
  sleepSoft: '#E4E4E1',
  sleepText: '#4A4A4A',
  workouts: '#7A7A7A',
  workoutsSoft: '#E4E4E1',
  workoutsText: '#5A5A5A',
  link: '#2A2A2A',
  linkSoft: '#E4E4E1',
  linkText: '#2A2A2A',
  stageDeep: '#1A1A1A',
  stageRem: '#6A6A6A',
  stageLight: '#A8A8A8',
  stageAwake: '#D71921',
  hero: '#0A0A0A',
  heroEnd: '#0A0A0A',
  heroForeground: '#F5F5F5',
  heroMuted: '#ABABAB',
  heroTrack: '#333333',
  heroDivider: 'rgba(245,245,245,0.16)',
  heroSteps: '#F5F5F5',
  heroHeart: '#FF4A52',
  heroLink: '#D0D0D0',
  heroWarn: '#BDBDBD',
  heroAccent: '#FF3B43',
};

const titikDark: Colors = {
  background: '#000000',
  card: '#0B0B0B',
  foreground: '#F5F5F5',
  muted: '#1C1C1C',
  mutedForeground: '#9A9A9A',
  hairline: 'rgba(245,245,245,0.28)',
  primary: '#E02A31',
  primaryForeground: '#FFFFFF',
  destructive: '#FF5A60',
  destructiveSoft: '#2E1214',
  warning: '#BDBDBD',
  switchOff: '#4A4A4A',
  steps: '#F5F5F5',
  stepsSoft: '#1C1C1C',
  stepsText: '#F5F5F5',
  heart: '#FF4D55',
  heartSoft: '#2E1214',
  heartText: '#FF5A60',
  sleep: '#B8B8B8',
  sleepSoft: '#1C1C1C',
  sleepText: '#B8B8B8',
  workouts: '#8C8C8C',
  workoutsSoft: '#1C1C1C',
  workoutsText: '#9A9A9A',
  link: '#D8D8D8',
  linkSoft: '#1C1C1C',
  linkText: '#D8D8D8',
  stageDeep: '#8A8A8A',
  stageRem: '#D0D0D0',
  stageLight: '#555555',
  stageAwake: '#FF4D55',
  hero: '#111111',
  heroEnd: '#111111',
  heroForeground: '#F5F5F5',
  heroMuted: '#ABABAB',
  heroTrack: '#3A3A3A',
  heroDivider: 'rgba(245,245,245,0.16)',
  heroSteps: '#F5F5F5',
  heroHeart: '#FF4A52',
  heroLink: '#D0D0D0',
  heroWarn: '#BDBDBD',
  heroAccent: '#FF3B43',
};

/** Matcha Latte: cream-green canvas, cream cards and a matcha-green primary. Always light. */
const matchaLight: Colors = {
  background: '#F1F4E4',
  card: '#FFFDF3',
  foreground: '#26301F',
  muted: '#E2E9CC',
  mutedForeground: '#5B6648',
  hairline: 'rgba(38,48,31,0.1)',
  primary: '#4F7A2A',
  primaryForeground: '#FFFFFF',
  destructive: '#A82A1C',
  destructiveSoft: '#F3E2D8',
  warning: '#9E5A00',
  switchOff: '#D0D8B8',
  steps: '#4F7A2A',
  stepsSoft: '#E6EED4',
  stepsText: '#497027',
  heart: '#D6455D',
  heartSoft: '#FFE5E8',
  heartText: '#B43A4E',
  sleep: '#6670C4',
  sleepSoft: '#E8EAFA',
  sleepText: '#5860A9',
  workouts: '#B97A1A',
  workoutsSoft: '#FBEFD2',
  workoutsText: '#905F14',
  link: '#2E8B6B',
  linkSoft: '#DBF2E8',
  linkText: '#27755A',
  stageDeep: '#4F5BB0',
  stageRem: '#9C80D6',
  stageLight: '#BDB6E8',
  stageAwake: '#DDA23A',
  hero: '#2F3D22',
  heroEnd: '#2F3D22',
  heroForeground: '#F6F8EA',
  heroMuted: '#C5D0AA',
  heroTrack: '#475B35',
  heroDivider: 'rgba(246,248,234,0.14)',
  heroSteps: '#B6E27A',
  heroHeart: '#FF9DAB',
  heroLink: '#8FE0B2',
  heroWarn: '#F5CB70',
  heroAccent: '#E3EB9A',
};

/** Liquid Glass: frosted glacial sky & midnight ocean surfaces with specular glass rims. */
const liquidGlassLight: Colors = {
  background: '#E8F2FC',
  card: '#F7FBFF',
  foreground: '#091422',
  muted: '#DCE9F8',
  mutedForeground: '#3B526E',
  hairline: '#AFCBE8',
  primary: '#0062CC',
  primaryForeground: '#FFFFFF',
  destructive: '#B42318',
  destructiveSoft: '#FDE7E4',
  warning: '#B45309',
  switchOff: '#B8CDE3',
  steps: '#0062CC',
  stepsSoft: '#D7EBFF',
  stepsText: '#004A99',
  heart: '#C8224A',
  heartSoft: '#FFE0E8',
  heartText: '#9B1436',
  sleep: '#4F5BD5',
  sleepSoft: '#E3E7FF',
  sleepText: '#3942AA',
  workouts: '#B95E04',
  workoutsSoft: '#FFEAD2',
  workoutsText: '#844000',
  link: '#0C7D56',
  linkSoft: '#D4F5E8',
  linkText: '#076142',
  stageDeep: '#3E48B3',
  stageRem: '#7D65D8',
  stageLight: '#9FA9EA',
  stageAwake: '#D9942A',
  hero: '#081B33',
  heroEnd: '#10345C',
  heroForeground: '#F4F9FF',
  heroMuted: '#ABC4E0',
  heroTrack: '#1F4975',
  heroDivider: 'rgba(244,249,255,0.16)',
  heroSteps: '#6CC6FF',
  heroHeart: '#FF94AC',
  heroLink: '#6EE7B7',
  heroWarn: '#FFC062',
  heroAccent: '#70D1FF',
};

const liquidGlassDark: Colors = {
  background: '#07111E',
  card: '#112033',
  foreground: '#F0F7FF',
  muted: '#1A2D46',
  mutedForeground: '#99B5D6',
  hairline: '#3A577D',
  primary: '#5EC8FF',
  primaryForeground: '#051322',
  destructive: '#FF8A80',
  destructiveSoft: '#41201E',
  warning: '#F5A63C',
  switchOff: '#364F6E',
  steps: '#5EC8FF',
  stepsSoft: '#12314F',
  stepsText: '#87D7FF',
  heart: '#FF7D97',
  heartSoft: '#43202D',
  heartText: '#FF96AB',
  sleep: '#9C90FF',
  sleepSoft: '#252452',
  sleepText: '#B5ACFF',
  workouts: '#F5A63C',
  workoutsSoft: '#423010',
  workoutsText: '#F8B95B',
  link: '#4EE0AC',
  linkSoft: '#0F362B',
  linkText: '#6CE9BD',
  stageDeep: '#5C52D6',
  stageRem: '#BBA3FA',
  stageLight: '#9C90FF',
  stageAwake: '#F5A63C',
  hero: '#071426',
  heroEnd: '#143257',
  heroForeground: '#F4F9FF',
  heroMuted: '#ABC4E0',
  heroTrack: '#204973',
  heroDivider: 'rgba(244,249,255,0.16)',
  heroSteps: '#70D1FF',
  heroHeart: '#FF98B0',
  heroLink: '#6EE7B7',
  heroWarn: '#FFC46B',
  heroAccent: '#70D1FF',
};

/** Crystal Glass: clear quartz & smoked obsidian neutral glass cards with crisp crystal accents. */
const crystalGlassLight: Colors = {
  background: '#ECEFF4',
  card: '#FAFBFC',
  foreground: '#0F131A',
  muted: '#E0E5EC',
  mutedForeground: '#475262',
  hairline: '#BFC9D6',
  primary: '#175CD3',
  primaryForeground: '#FFFFFF',
  destructive: '#B42318',
  destructiveSoft: '#FEE4E2',
  warning: '#B54708',
  switchOff: '#C2CAD6',
  steps: '#175CD3',
  stepsSoft: '#DDE9FC',
  stepsText: '#1246A3',
  heart: '#C62849',
  heartSoft: '#FFE1E7',
  heartText: '#991834',
  sleep: '#535DC9',
  sleepSoft: '#E5E8FA',
  sleepText: '#3E469E',
  workouts: '#B85A06',
  workoutsSoft: '#FEEAD4',
  workoutsText: '#853D00',
  link: '#0E7B55',
  linkSoft: '#D7F3E7',
  linkText: '#085E40',
  stageDeep: '#434CAE',
  stageRem: '#826AD4',
  stageLight: '#A5AFE6',
  stageAwake: '#D8932B',
  hero: '#10151E',
  heroEnd: '#1E293B',
  heroForeground: '#F7F9FC',
  heroMuted: '#AEB9C9',
  heroTrack: '#3A4B66',
  heroDivider: 'rgba(247,249,252,0.16)',
  heroSteps: '#74BCFF',
  heroHeart: '#FF94AC',
  heroLink: '#6CE5B6',
  heroWarn: '#FFC266',
  heroAccent: '#74BCFF',
};

const crystalGlassDark: Colors = {
  background: '#090C11',
  card: '#141923',
  foreground: '#F5F7FA',
  muted: '#1E2634',
  mutedForeground: '#A0ACB9',
  hairline: '#3B465A',
  primary: '#73BDFF',
  primaryForeground: '#09111C',
  destructive: '#FF8A80',
  destructiveSoft: '#41201E',
  warning: '#F5A63C',
  switchOff: '#3A4454',
  steps: '#73BDFF',
  stepsSoft: '#152C44',
  stepsText: '#95CEFF',
  heart: '#FF7C96',
  heartSoft: '#42202B',
  heartText: '#FF96AB',
  sleep: '#9E93FF',
  sleepSoft: '#25244E',
  sleepText: '#B7AEFF',
  workouts: '#F5A63C',
  workoutsSoft: '#402E11',
  workoutsText: '#F8BA5C',
  link: '#4EE0AC',
  linkSoft: '#113429',
  linkText: '#6CE9BD',
  stageDeep: '#5D54CF',
  stageRem: '#BCA5F8',
  stageLight: '#9E93FF',
  stageAwake: '#F5A63C',
  hero: '#0C1018',
  heroEnd: '#1B2433',
  heroForeground: '#F7F9FC',
  heroMuted: '#AEB9C9',
  heroTrack: '#384760',
  heroDivider: 'rgba(247,249,252,0.16)',
  heroSteps: '#73BDFF',
  heroHeart: '#FF96AB',
  heroLink: '#6CE9BD',
  heroWarn: '#FFC46B',
  heroAccent: '#73BDFF',
};

const JAKARTA_FONTS: FontFamilies = {
  regular: JAKARTA.w500,
  medium: JAKARTA.w600,
  bold: JAKARTA.w700,
  heavy: JAKARTA.w800,
  numeral: JAKARTA.w800,
  headline: JAKARTA.w800,
};

const classicType: Typography = {
  fonts: JAKARTA_FONTS,
  numeral: {
    hero: { size: 56, line: 60, tracking: -1.5, unit: 15 },
    lg: { size: 32, line: 38, tracking: -0.5, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.3, unit: 13 },
    sm: { size: 18, line: 24, tracking: 0, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.5 },
};

/** Body one weight heavier than classic (the app bundles Jakarta 500 to 800); Bebas Neue, tall and condensed, for the numerals and titles. */
const sportType: Typography = {
  fonts: {
    regular: JAKARTA.w600,
    medium: JAKARTA.w700,
    bold: JAKARTA.w800,
    heavy: JAKARTA.w800,
    numeral: 'BebasNeue_400Regular',
    headline: 'BebasNeue_400Regular',
  },
  numeral: {
    hero: { size: 78, line: 80, tracking: 0.5, unit: 16 },
    lg: { size: 44, line: 46, tracking: 0.4, unit: 14 },
    md: { size: 32, line: 34, tracking: 0.3, unit: 13 },
    sm: { size: 23, line: 26, tracking: 0.2, unit: 12 },
  },
  title: { size: 36, line: 38, tracking: 0.6 },
};

/** Jakarta body, Space Grotesk numerals: a technical, instrument-panel figure. */
const oceanType: Typography = {
  fonts: { ...JAKARTA_FONTS, numeral: SPACE_GROTESK.w700 },
  numeral: {
    hero: { size: 58, line: 62, tracking: -2, unit: 15 },
    lg: { size: 33, line: 38, tracking: -0.8, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.5, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.5 },
};

/** Manrope throughout: calm, very large, tightly tracked numerals on the black. */
const amoledType: Typography = {
  fonts: {
    regular: MANROPE.w500,
    medium: MANROPE.w600,
    bold: MANROPE.w700,
    heavy: MANROPE.w800,
    numeral: MANROPE.w800,
    headline: MANROPE.w800,
  },
  numeral: {
    hero: { size: 64, line: 66, tracking: -2.5, unit: 15 },
    lg: { size: 36, line: 42, tracking: -1.2, unit: 14 },
    md: { size: 26, line: 32, tracking: -0.8, unit: 13 },
    sm: { size: 19, line: 24, tracking: -0.3, unit: 12 },
  },
  title: { size: 30, line: 36, tracking: -0.8 },
};

/** Space Grotesk text with JetBrains Mono numerals: a digital readout. Mono glyphs are wide, so the figures are smaller than classic's. */
const neonType: Typography = {
  fonts: {
    regular: SPACE_GROTESK.w500,
    medium: SPACE_GROTESK.w600,
    bold: SPACE_GROTESK.w700,
    heavy: SPACE_GROTESK.w700,
    numeral: 'JetBrainsMono_800ExtraBold',
    headline: SPACE_GROTESK.w700,
  },
  numeral: {
    hero: { size: 50, line: 56, tracking: -1.5, unit: 14 },
    lg: { size: 28, line: 34, tracking: -0.8, unit: 13 },
    md: { size: 21, line: 28, tracking: -0.5, unit: 12 },
    sm: { size: 16, line: 22, tracking: -0.2, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.4 },
};

/** Manrope text and numerals; the only theme with a gradient panel, so the numerals are big and plain on it. */
const sunsetType: Typography = {
  fonts: {
    regular: MANROPE.w500,
    medium: MANROPE.w600,
    bold: MANROPE.w700,
    heavy: MANROPE.w800,
    numeral: SPACE_GROTESK.w700,
    headline: MANROPE.w800,
  },
  numeral: {
    hero: { size: 62, line: 66, tracking: -2.4, unit: 15 },
    lg: { size: 35, line: 40, tracking: -1, unit: 14 },
    md: { size: 25, line: 30, tracking: -0.6, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 30, line: 36, tracking: -0.7 },
};

/** Fraunces (a soft-serif, warm like carved wood) for titles; Manrope for text and the tabular numerals. */
const soganType: Typography = {
  fonts: {
    regular: MANROPE.w500,
    medium: MANROPE.w600,
    bold: MANROPE.w700,
    heavy: MANROPE.w800,
    numeral: MANROPE.w800,
    headline: 'Fraunces_800ExtraBold',
  },
  numeral: {
    hero: { size: 54, line: 58, tracking: -1.4, unit: 15 },
    lg: { size: 31, line: 37, tracking: -0.6, unit: 14 },
    md: { size: 23, line: 29, tracking: -0.4, unit: 13 },
    sm: { size: 17, line: 23, tracking: -0.1, unit: 12 },
  },
  title: { size: 31, line: 37, tracking: -0.6 },
};

/** Archivo Black numerals: heavy, chunky, a little wide, like a 70s race number. */
const retroType: Typography = {
  fonts: {
    regular: ARCHIVO.w500,
    medium: ARCHIVO.w600,
    bold: ARCHIVO.w700,
    heavy: ARCHIVO.w800,
    numeral: ARCHIVO.w900,
    headline: ARCHIVO.w900,
  },
  numeral: {
    hero: { size: 60, line: 64, tracking: -2, unit: 15 },
    lg: { size: 34, line: 40, tracking: -1, unit: 14 },
    md: { size: 25, line: 30, tracking: -0.6, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 29, line: 35, tracking: -0.8 },
};

/** Nunito text, Archivo numerals (sturdy, like trail signs) and Fraunces titles. */
const forestType: Typography = {
  fonts: {
    regular: NUNITO.w500,
    medium: NUNITO.w600,
    bold: NUNITO.w700,
    heavy: NUNITO.w800,
    numeral: ARCHIVO.w800,
    headline: 'Fraunces_800ExtraBold',
  },
  numeral: {
    hero: { size: 58, line: 62, tracking: -1.6, unit: 15 },
    lg: { size: 33, line: 39, tracking: -0.7, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.4, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.1, unit: 12 },
  },
  title: { size: 31, line: 37, tracking: -0.6 },
};

/** Rounded Nunito everywhere; light-handed tracking so the numerals stay friendly. */
const softType: Typography = {
  fonts: {
    regular: NUNITO.w500,
    medium: NUNITO.w600,
    bold: NUNITO.w700,
    heavy: NUNITO.w800,
    numeral: NUNITO.w800,
    headline: NUNITO.w800,
  },
  numeral: {
    hero: { size: 54, line: 60, tracking: -0.8, unit: 15 },
    lg: { size: 31, line: 38, tracking: -0.3, unit: 14 },
    md: { size: 23, line: 30, tracking: -0.1, unit: 13 },
    sm: { size: 18, line: 24, tracking: 0, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.3 },
};

/** Space Grotesk text, JetBrains Mono for numerals and titles: a terminal, in black and white. */
const monoType: Typography = {
  fonts: {
    regular: SPACE_GROTESK.w500,
    medium: SPACE_GROTESK.w600,
    bold: SPACE_GROTESK.w700,
    heavy: SPACE_GROTESK.w700,
    numeral: 'JetBrainsMono_800ExtraBold',
    headline: 'JetBrainsMono_800ExtraBold',
  },
  numeral: {
    hero: { size: 48, line: 54, tracking: -2, unit: 14 },
    lg: { size: 27, line: 33, tracking: -1, unit: 13 },
    md: { size: 20, line: 27, tracking: -0.6, unit: 12 },
    sm: { size: 16, line: 22, tracking: -0.3, unit: 12 },
  },
  title: { size: 24, line: 32, tracking: -0.8 },
};

/** Quicksand text, Nunito numerals (Quicksand's digits are proportional, they would jitter in a timer) and a DM Serif Display title: a soft, editorial blossom. */
const sakuraType: Typography = {
  fonts: {
    regular: QUICKSAND.w500,
    medium: QUICKSAND.w600,
    bold: QUICKSAND.w700,
    heavy: QUICKSAND.w700,
    numeral: NUNITO.w800,
    headline: 'DMSerifDisplay_400Regular',
  },
  numeral: {
    hero: { size: 56, line: 62, tracking: -1, unit: 15 },
    lg: { size: 32, line: 38, tracking: -0.4, unit: 14 },
    md: { size: 23, line: 30, tracking: -0.2, unit: 13 },
    sm: { size: 18, line: 24, tracking: 0, unit: 12 },
  },
  title: { size: 30, line: 36, tracking: 0 },
};

/** Jakarta text and numerals with Quicksand titles: classic's build, rounder and lighter at the top. */
const lavenderType: Typography = {
  fonts: { ...JAKARTA_FONTS, headline: QUICKSAND.w700 },
  numeral: {
    hero: { size: 56, line: 60, tracking: -1.4, unit: 15 },
    lg: { size: 32, line: 38, tracking: -0.5, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.3, unit: 13 },
    sm: { size: 18, line: 24, tracking: 0, unit: 12 },
  },
  title: { size: 29, line: 35, tracking: -0.3 },
};

/** Nunito text, Archivo numerals (sturdy against the soft canvas) and DM Serif Display titles. */
const peachType: Typography = {
  fonts: {
    regular: NUNITO.w500,
    medium: NUNITO.w600,
    bold: NUNITO.w700,
    heavy: NUNITO.w800,
    numeral: ARCHIVO.w800,
    headline: 'DMSerifDisplay_400Regular',
  },
  numeral: {
    hero: { size: 58, line: 62, tracking: -1.6, unit: 15 },
    lg: { size: 33, line: 38, tracking: -0.8, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.5, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 30, line: 36, tracking: 0 },
};

/** Manrope text and numerals with DM Serif Display titles: jewelry-case calm, big tightly tracked figures. */
const roseGoldType: Typography = {
  fonts: {
    regular: MANROPE.w500,
    medium: MANROPE.w600,
    bold: MANROPE.w700,
    heavy: MANROPE.w800,
    numeral: MANROPE.w800,
    headline: 'DMSerifDisplay_400Regular',
  },
  numeral: {
    hero: { size: 60, line: 64, tracking: -2, unit: 15 },
    lg: { size: 34, line: 40, tracking: -1, unit: 14 },
    md: { size: 25, line: 31, tracking: -0.6, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 31, line: 37, tracking: -0.2 },
};

/** Nunito throughout with Quicksand titles: the roundest, puffiest build. */
const strawberryType: Typography = {
  fonts: {
    regular: NUNITO.w500,
    medium: NUNITO.w600,
    bold: NUNITO.w700,
    heavy: NUNITO.w800,
    numeral: NUNITO.w800,
    headline: QUICKSAND.w700,
  },
  numeral: {
    hero: { size: 56, line: 62, tracking: -0.6, unit: 15 },
    lg: { size: 32, line: 38, tracking: -0.3, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.1, unit: 13 },
    sm: { size: 18, line: 24, tracking: 0, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.2 },
};

/** Quicksand text and titles, Space Grotesk numerals: a gentle body with a crisp, modern figure. */
const matchaType: Typography = {
  fonts: {
    regular: QUICKSAND.w500,
    medium: QUICKSAND.w600,
    bold: QUICKSAND.w700,
    heavy: QUICKSAND.w700,
    numeral: SPACE_GROTESK.w700,
    headline: QUICKSAND.w700,
  },
  numeral: {
    hero: { size: 56, line: 60, tracking: -2, unit: 15 },
    lg: { size: 32, line: 38, tracking: -0.9, unit: 14 },
    md: { size: 24, line: 30, tracking: -0.5, unit: 13 },
    sm: { size: 18, line: 24, tracking: -0.2, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.4 },
};

/** Space Grotesk text; Doto (a dot-matrix display face) for every figure and title. Doto is monospaced (0.6 em a glyph) and its dots need size: the smallest numeral is 20. */
const titikType: Typography = {
  fonts: {
    regular: SPACE_GROTESK.w500,
    medium: SPACE_GROTESK.w600,
    bold: SPACE_GROTESK.w700,
    heavy: SPACE_GROTESK.w700,
    numeral: 'Doto_900Black',
    headline: 'Doto_900Black',
  },
  numeral: {
    hero: { size: 56, line: 62, tracking: -1, unit: 15 },
    lg: { size: 34, line: 40, tracking: -0.5, unit: 14 },
    md: { size: 26, line: 32, tracking: -0.4, unit: 13 },
    sm: { size: 20, line: 26, tracking: -0.2, unit: 12 },
  },
  title: { size: 28, line: 34, tracking: -0.4 },
};

export const THEMES: readonly Theme[] = [
  {
    id: 'classic',
    appearance: 'system',
    palettes: { light: classicLight, dark: classicDark },
    radius: { card: 24, tile: 18, input: 14, control: 999, bar: 28 },
    type: classicType,
  },
  {
    id: 'sport',
    appearance: 'dark',
    palettes: { light: sportDark, dark: sportDark },
    radius: { card: 12, tile: 10, input: 8, control: 8, bar: 14 },
    type: sportType,
  },
  {
    id: 'ocean',
    appearance: 'system',
    palettes: { light: oceanLight, dark: oceanDark },
    radius: { card: 20, tile: 16, input: 12, control: 999, bar: 24 },
    type: oceanType,
  },
  {
    id: 'amoled',
    appearance: 'dark',
    palettes: { light: amoledDark, dark: amoledDark },
    radius: { card: 22, tile: 18, input: 14, control: 999, bar: 999 },
    type: amoledType,
  },
  {
    id: 'neon',
    appearance: 'dark',
    palettes: { light: neonDark, dark: neonDark },
    radius: { card: 10, tile: 8, input: 6, control: 6, bar: 12 },
    type: neonType,
    decoration: 'lanes',
  },
  {
    id: 'sunset',
    appearance: 'dark',
    palettes: { light: sunsetDark, dark: sunsetDark },
    radius: { card: 26, tile: 20, input: 14, control: 999, bar: 30 },
    type: sunsetType,
  },
  {
    id: 'sogan',
    appearance: 'system',
    palettes: { light: soganLight, dark: soganDark },
    radius: { card: 14, tile: 10, input: 8, control: 10, bar: 18 },
    type: soganType,
    decoration: 'kawung',
  },
  {
    id: 'retro',
    appearance: 'light',
    palettes: { light: retroLight, dark: retroLight },
    radius: { card: 18, tile: 14, input: 10, control: 14, bar: 16 },
    type: retroType,
  },
  {
    id: 'forest',
    appearance: 'system',
    palettes: { light: forestLight, dark: forestDark },
    radius: { card: 20, tile: 14, input: 10, control: 14, bar: 22 },
    type: forestType,
    decoration: 'leaves',
  },
  {
    id: 'soft',
    appearance: 'system',
    palettes: { light: softLight, dark: softDark },
    radius: { card: 30, tile: 22, input: 18, control: 999, bar: 34 },
    type: softType,
  },
  {
    id: 'mono',
    appearance: 'system',
    palettes: { light: monoLight, dark: monoDark },
    radius: { card: 4, tile: 4, input: 2, control: 2, bar: 4 },
    type: monoType,
  },
  {
    id: 'sakura',
    appearance: 'system',
    palettes: { light: sakuraLight, dark: sakuraDark },
    radius: { card: 28, tile: 20, input: 16, control: 999, bar: 32 },
    type: sakuraType,
    decoration: 'petals',
  },
  {
    id: 'lavender',
    appearance: 'system',
    palettes: { light: lavenderLight, dark: lavenderDark },
    radius: { card: 22, tile: 16, input: 12, control: 14, bar: 26 },
    type: lavenderType,
  },
  {
    id: 'peach',
    appearance: 'light',
    palettes: { light: peachLight, dark: peachLight },
    radius: { card: 24, tile: 18, input: 14, control: 999, bar: 30 },
    type: peachType,
  },
  {
    id: 'rosegold',
    appearance: 'dark',
    palettes: { light: roseGoldDark, dark: roseGoldDark },
    radius: { card: 16, tile: 12, input: 10, control: 12, bar: 20 },
    type: roseGoldType,
  },
  {
    id: 'strawberry',
    appearance: 'light',
    palettes: { light: strawberryLight, dark: strawberryLight },
    radius: { card: 32, tile: 24, input: 20, control: 999, bar: 36 },
    type: strawberryType,
  },
  {
    id: 'matcha',
    appearance: 'light',
    palettes: { light: matchaLight, dark: matchaLight },
    radius: { card: 18, tile: 14, input: 10, control: 999, bar: 24 },
    type: matchaType,
  },
  {
    id: 'titik',
    appearance: 'system',
    palettes: { light: titikLight, dark: titikDark },
    radius: { card: 24, tile: 16, input: 14, control: 999, bar: 30 },
    type: titikType,
    decoration: 'dots',
    outlined: true,
    dottedRings: true,
  },
  {
    id: 'liquidglass',
    appearance: 'system',
    palettes: { light: liquidGlassLight, dark: liquidGlassDark },
    radius: { card: 26, tile: 18, input: 14, control: 999, bar: 32 },
    type: oceanType,
    decoration: 'glass',
    outlined: true,
    glass: true,
  },
  {
    id: 'crystalglass',
    appearance: 'system',
    palettes: { light: crystalGlassLight, dark: crystalGlassDark },
    radius: { card: 24, tile: 16, input: 12, control: 999, bar: 30 },
    type: amoledType,
    decoration: 'glass',
    outlined: true,
    glass: true,
  },
  {
    id: 'huawei',
    appearance: 'system',
    palettes: { light: huaweiLight, dark: huaweiDark },
    radius: { card: 20, tile: 16, input: 12, control: 999, bar: 24 },
    type: amoledType,
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'classic';

export function getTheme(id: ThemeId): Theme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

/** A stored value back to a theme id; anything unknown (an old or removed theme) is the default. */
export function parseThemeId(value: string | null | undefined): ThemeId {
  return THEMES.find((theme) => theme.id === value)?.id ?? DEFAULT_THEME_ID;
}

/** The light/dark the theme is drawn in, given what the phone reports and any manual mode override. */
export function resolveScheme(theme: Theme, system: Scheme, preference: SchemePreference = 'system'): Scheme {
  if (theme.appearance !== 'system') return theme.appearance;
  return preference === 'system' ? system : preference;
}

/** Every font family a theme draws with, once each: what has to be registered before its first frame. */
export function themeFontFamilies(theme: Theme): FontFamilyName[] {
  return [...new Set(Object.values(theme.type.fonts))];
}
