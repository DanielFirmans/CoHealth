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
  const [uiMode, setUiModeState] = useState<UiMode>(() => readStoredUiMode());
  const [themeId, setId] = useState<ThemeId>(() => {
    const mode = readStoredUiMode();
    const id = readStoredThemeId();
    const pref = readStoredSchemePreference();
    applyNativeScheme(activeThemeFor(mode, id), pref);
    return id;
  });
  // While a pinned theme is active React Native reports the pinned value, so remember what the
  // phone last said while a system theme was showing.
  const reported = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [system, setSystem] = useState<Scheme>(reported);
  const classicTheme = getTheme(themeId);
  const theme = activeThemeFor(uiMode, themeId);
  if (theme.appearance === 'system' && schemePreference === 'system' && system !== reported) setSystem(reported);

  const scheme = resolveScheme(theme, system, schemePreference);
  const colors = theme.palettes[scheme];

  const setSchemePreference = useCallback(
    (pref: SchemePreference) => {
      setSchemePrefState(pref);
      applyNativeScheme(theme, pref);
      try {
        Storage.setItemSync(SCHEME_PREF_KEY, pref);
      } catch {
        // Non-fatal if storage write fails.
      }
    },
    [theme],
  );

  const setUiMode = useCallback(
    async (nextMode: UiMode) => {
      const targetTheme = activeThemeFor(nextMode, themeId);
      await loadThemeFonts(targetTheme).catch(() => undefined);
      applyNativeScheme(targetTheme, schemePreference);
      try {
        Storage.setItemSync(UI_MODE_KEY, nextMode);
      } catch {
        // Non-fatal if storage write fails.
      }
      setUiModeState(nextMode);
    },
    [themeId, schemePreference],
  );

  useEffect(() => {
    // Root view color: shows behind the navigation bar and during overscroll and screen transitions.
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  const applyThemeAndRestart = useCallback(
    async (id: ThemeId) => {
      if (id === 'huawei') {
        await setUiMode('huawei');
        return;
      }
      const next = getTheme(id);
      applyNativeScheme(next, schemePreference);
      try {
        Storage.setItemSync(THEME_KEY, next.id);
        Storage.setItemSync(UI_MODE_KEY, 'classic');
      } catch {
        // Not saved: the restart comes back in the old theme and the picker shows it.
      }
      await notePrefChanged('theme');
      await restartApp();
    },
    [schemePreference, setUiMode],
  );

  // A theme pulled from the account was just written to the kv store. Not an interruption to restart for: it is shown live,
  // once its fonts are registered, and the next launch starts clean in it.
  useEffect(
    () =>
      subscribePrefApplied('theme', () => {
        const nextClassic = getTheme(readStoredThemeId());
        const nextActive = activeThemeFor(uiMode, nextClassic.id);
        void loadThemeFonts(nextActive)
          .catch(() => undefined)
          .then(() => {
            applyNativeScheme(nextActive, readStoredSchemePreference());
            setId(nextClassic.id);
          });
      }),
    [uiMode],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      classicTheme,
      uiMode,
      isHuawei: uiMode === 'huawei',
      setUiMode,
      scheme,
      schemePreference,
      systemScheme: system,
      colors,
      radius: theme.radius,
      fonts: theme.type.fonts,
      numeral: theme.type.numeral,
      title: theme.type.title,
      setSchemePreference,
      applyThemeAndRestart,
    }),
    [
      theme,
      classicTheme,
      uiMode,
      setUiMode,
      scheme,
      schemePreference,
      system,
      colors,
      setSchemePreference,
      applyThemeAndRestart,
    ],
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
