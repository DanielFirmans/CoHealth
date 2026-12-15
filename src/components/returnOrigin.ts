import type { Href } from 'expo-router';

export type OriginTab = '/' | '/workouts' | '/watch';

export interface ReturnOrigin {
  tab: OriginTab;
  /** Route segment inside `/settings/<entry>` where the cross-tab jump landed. */
  entry: string;
}

let currentOrigin: ReturnOrigin | null = null;

/** Extracts the route name inside `/settings/<name>` (e.g. `'/settings/hr-zones'` -> `'hr-zones'`). */
export function settingsEntryName(href: string): string {
  const clean = href.split('?')[0] ?? href;
  return clean.replace(/^\/settings\//, '').replace(/\/+$/, '');
}

export function setReturnOrigin(origin: ReturnOrigin | null): void {
  currentOrigin = origin;
}

export function getReturnOrigin(): ReturnOrigin | null {
  return currentOrigin;
}

export function clearReturnOrigin(): void {
  currentOrigin = null;
}

/**
 * Returns the origin tab and clears it ONLY when `currentRouteName` matches the entry screen
 * that was opened from another tab (so deeper sub-screens like `notifications` -> `notification-apps`
 * still pop normally first).
 */
export function consumeReturnOriginFor(currentRouteName: string | undefined): OriginTab | null {
  if (!currentOrigin) return null;
  if (currentRouteName && currentRouteName !== currentOrigin.entry) return null;
  const tab = currentOrigin.tab;
  currentOrigin = null;
  return tab;
}

/** Opens a `/settings/*` screen from another tab so pressing Back returns directly to `originTab`. */
export function openSettingsFromTab(router: { push: (href: Href) => void }, href: Href, originTab: OriginTab): void {
  const path = typeof href === 'string' ? href : href.pathname;
  currentOrigin = { tab: originTab, entry: settingsEntryName(path) };
  router.push(href);
}
