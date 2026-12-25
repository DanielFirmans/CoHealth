import Storage from 'expo-sqlite/kv-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { notePrefChanged, subscribePrefApplied } from '@/cloud/prefsSync';

import { loadThemeFonts } from './fonts';
import { restartApp } from './restart';
import {
  DEFAULT_THEME_ID,
  getTheme,
  parseThemeId,
  resolveScheme,
  type Colors,
  type Scheme,
  type SchemePreference,
  type Theme,
  type ThemeId,
} from './themes';
import { DEFAULT_UI_MODE, parseUiMode, UI_MODE_KEY, type UiMode } from './uiMode';

/** The kv-store key of the choice; also the synced preference `theme` (`src/cloud/syncInventory.ts`). */
export const THEME_KEY = 'app_theme';
export const SCHEME_PREF_KEY = 'app_scheme_pref';

function parseSchemePreference(value: string | null | undefined): SchemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

interface ThemeContextValue {
  theme: Theme;
  /** The Classic CoHealth theme remembered even while Huawei Health UI is active. */
  classicTheme: Theme;
  /** Active UI layout mode (`'huawei'` = Huawei Health AMOLED UI, `'classic'` = Classic CoHealth UI). */
  uiMode: UiMode;
  isHuawei: boolean;
  setUiMode: (mode: UiMode) => Promise<void>;
  /** Light or dark as drawn: pinned by the theme, else `schemePreference` or phone's setting. */
  scheme: Scheme;
  /** User's mode override for adaptive themes (`system` | `light` | `dark`). */
  schemePreference: SchemePreference;
  /** What the phone itself is set to; the light/dark a system-following theme would use. */
  systemScheme: Scheme;
  colors: Colors;
  radius: Theme['radius'];
  fonts: Theme['type']['fonts'];
  numeral: Theme['type']['numeral'];
  title: Theme['type']['title'];
  setSchemePreference: (pref: SchemePreference) => void;
  /**
   * Saves the choice and restarts the app in it. A theme is not swapped live: the navigators, the native bars and every
   * `StyleSheet` made from the old theme would each have to be told, and one that is missed keeps the old colors. A restart
   * starts everything from the saved theme, which `ThemeProvider` reads synchronously, so the first frame is already right.
   */
  applyThemeAndRestart: (id: ThemeId) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Pins the whole app (status bar, navigation bar, native dialogs and pickers) to the theme's
 * light/dark, or hands it back to the phone. `unspecified` makes React Native re-read the system value.
 */
function applyNativeScheme(theme: Theme, preference: SchemePreference): void {
  if (theme.appearance !== 'system') Appearance.setColorScheme(theme.appearance);
  else Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
}

function readStoredThemeId(): ThemeId {
  try {
    return parseThemeId(Storage.getItemSync(THEME_KEY));
  } catch {
    return DEFAULT_THEME_ID;
  }
}

function readStoredSchemePreference(): SchemePreference {
  try {
    return parseSchemePreference(Storage.getItemSync(SCHEME_PREF_KEY));
  } catch {
    return 'system';
  }
}

function readStoredUiMode(): UiMode {
  try {
    return parseUiMode(Storage.getItemSync(UI_MODE_KEY));
  } catch {
    return DEFAULT_UI_MODE;
  }
}

function activeThemeFor(uiMode: UiMode, classicId: ThemeId): Theme {
  return uiMode === 'huawei' ? getTheme('huawei') : getTheme(classicId);
}

/**
 * Holds the chosen UI mode (`huawei` vs `classic`) and Classic theme. Both are read synchronously from the kv store before the
 * first render, and the phone's scheme is pinned (or released) to match in the same step.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [schemePreference, setSchemePrefState] = useState<SchemePreference>(() => readStoredSchemePreference());
  const reported = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = getTheme('huawei');
  const classicTheme = theme;
  const uiMode: UiMode = 'huawei';
  const scheme: Scheme = resolveScheme(theme, reported, schemePreference);
  const colors = theme.palettes[scheme];

  useEffect(() => {
    applyNativeScheme(theme, scheme);
  }, [theme, scheme]);

  const setSchemePreference = useCallback((pref: SchemePreference) => {
    setSchemePrefState(pref);
    try {
      Storage.setItemSync(SCHEME_PREF_KEY, pref);
    } catch {
      // Non-fatal
    }
  }, []);

  const setUiMode = useCallback(async (_nextMode: UiMode) => {
    // Huawei AMOLED UI is the sole interface.
  }, []);

  useEffect(() => {
    // Root view color: shows behind the navigation bar and during overscroll and screen transitions.
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  const applyThemeAndRestart = useCallback(async (_id: ThemeId) => {
    // Huawei AMOLED UI is the sole interface.
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      classicTheme,
      uiMode,
      isHuawei: true,
      setUiMode,
      scheme,
      schemePreference,
      systemScheme: reported,
      colors,
      radius: theme.radius,
      fonts: theme.type.fonts,
      numeral: theme.type.numeral,
      title: theme.type.title,
      setSchemePreference,
      applyThemeAndRestart,
    }),
    [theme, classicTheme, setUiMode, scheme, schemePreference, reported, colors, setSchemePreference, applyThemeAndRestart],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme needs a ThemeProvider above it (see the root layout).');
  return value;
}

export function useColors(): Colors {
  return useTheme().colors;
}
