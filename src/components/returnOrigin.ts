import type { Href, useRouter } from 'expo-router';

type AppRouter = ReturnType<typeof useRouter>;

export type OriginTab = '/' | '/workouts' | '/workouts/record' | '/watch' | '/settings';

export interface ReturnOrigin {
  tab: OriginTab;
  /** Route key where the cross-tab jump landed (e.g. `'hr-zones'` or `'workouts/records'` or `'routes/loop'`). */
  entry: string;
  /** Optional stack group (`'settings'`, `'workouts'`, `'routes'`, `'watch'`). */
  group?: string;
}

let currentOrigin: ReturnOrigin | null = null;

/** Extracts the route name inside `/settings/<name>` (e.g. `'/settings/hr-zones'` -> `'hr-zones'`). */
export function settingsEntryName(href: string): string {
  const clean = href.split('?')[0] ?? href;
  return clean.replace(/^\/settings\//, '').replace(/\/+$/, '');
}

/** Splits a route path into `{ group, entry }` (e.g. `'/routes/loop'` -> `{ group: 'routes', entry: 'loop' }`). */
export function parseCrossTabHref(href: string): { group: string; entry: string } {
  const clean = (href.split('?')[0] ?? href).replace(/^\/+/, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return { group: '', entry: 'index' };
  if (parts.length === 1) return { group: parts[0], entry: 'index' };
  const [group, second] = parts;
  // Dynamic segments like `/workouts/123` map to `[id]` in expo-router route names.
  const entry = /^\d+$/.test(second) ? '[id]' : second;
  return { group, entry };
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
export function consumeReturnOriginFor(currentRouteName: string | undefined, group?: string): OriginTab | null {
  if (!currentOrigin) return null;
  if (group && currentOrigin.group && currentOrigin.group !== group) return null;
  if (currentRouteName && currentRouteName !== currentOrigin.entry) return null;
  const tab = currentOrigin.tab;
  currentOrigin = null;
  return tab;
}

/** Opens a `/settings/*` screen from another tab so pressing Back returns directly to `originTab`. */
export function openSettingsFromTab(router: { push: (href: Href) => void }, href: Href, originTab: OriginTab): void {
  const path = typeof href === 'string' ? href : href.pathname;
  currentOrigin = { tab: originTab, entry: settingsEntryName(path), group: 'settings' };
  router.push(href);
}

/** Opens any cross-tab route (e.g. `/workouts/records`, `/routes/loop`, `/watch/sensors`, `/reports`) so Back returns directly to `originTab`. Defaults to `withAnchor: true` so the target stack always keeps its root `index`. */
export function openCrossTab(
  router: Pick<AppRouter, 'push'>,
  href: Href,
  originTab: OriginTab,
  options?: Parameters<AppRouter['push']>[1],
): void {
  const path = typeof href === 'string' ? href : href.pathname;
  const { group, entry } = parseCrossTabHref(path);
  currentOrigin = { tab: originTab, entry, group };
  router.push(href, options ?? { withAnchor: true });
}
