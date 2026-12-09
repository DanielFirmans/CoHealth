/**
 * Where the floating tab bar is shown. Pure, so the mapping is unit tested.
 *
 * "More" (`settings`, the Settings stack) is the fourth tab; Watch is the third tab (`watch`).
 */

/** The route name of the "More" tab. It is the Settings stack, so `/settings` and every `/settings/*` link keep working. */
export const MORE_ROUTE = 'settings';

/** The tabs whose stack index is a top-level root: Today, Workouts, Watch and More (the Settings stack). */
const ROOT_TABS: Record<string, true> = { index: true, workouts: true, watch: true, [MORE_ROUTE]: true };

/** The route name a stack's first screen has (`app/<tab>/index.tsx`). */
const STACK_ROOT = 'index';

/**
 * True when the floating bar is shown: the focused tab is Today, Workouts, Watch or More and the screen on top of its stack is
 * that tab's root list (`focusedChild` is the stack's focused route name, undefined while the stack has not mounted: Today has no
 * stack).
 */
export function isTabRoot(focusedTab: string, focusedChild: string | undefined): boolean {
  if (!Object.hasOwn(ROOT_TABS, focusedTab)) return false;
  return focusedChild === undefined || focusedChild === STACK_ROOT;
}
