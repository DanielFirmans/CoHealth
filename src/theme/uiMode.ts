/**
 * Active UI layout mode (`'huawei'` vs `'classic'`), persisted locally in kv-store.
 * Default is `'huawei'` (AMOLED dark inspired by Huawei Health); switching to `'classic'`
 * restores the user's chosen Classic CoHealth theme and Light/Dark preference without data loss.
 */

export type UiMode = 'huawei' | 'classic';

export const UI_MODE_KEY = 'app_ui_mode';
export const DEFAULT_UI_MODE: UiMode = 'huawei';

export function parseUiMode(value: string | null | undefined): UiMode {
  return value === 'classic' || value === 'huawei' ? value : DEFAULT_UI_MODE;
}
