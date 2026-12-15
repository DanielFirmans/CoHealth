import { describe, expect, test } from 'bun:test';

import {
  clearReturnOrigin,
  consumeReturnOriginFor,
  getReturnOrigin,
  openCrossTab,
  openSettingsFromTab,
  settingsEntryName,
} from './returnOrigin';

describe('returnOrigin', () => {
  test('extracts settings route entry name', () => {
    expect(settingsEntryName('/settings/hr-zones')).toBe('hr-zones');
    expect(settingsEntryName('/settings/health-monitoring?foo=1')).toBe('health-monitoring');
  });

  test('returns to origin only when leaving the entry screen, not a deeper child', () => {
    clearReturnOrigin();
    let pushed: unknown = null;
    openSettingsFromTab({ push: (h) => { pushed = h; } }, '/settings/notifications', '/watch');
    expect(pushed).toBe('/settings/notifications');
    expect(getReturnOrigin()).toEqual({ tab: '/watch', entry: 'notifications', group: 'settings' });

    // Deeper screen under notifications should pop normally and keep origin intact.
    expect(consumeReturnOriginFor('notification-apps', 'settings')).toBeNull();
    expect(getReturnOrigin()).toEqual({ tab: '/watch', entry: 'notifications', group: 'settings' });

    // Leaving notifications returns directly to Devices and clears origin.
    expect(consumeReturnOriginFor('notifications', 'settings')).toBe('/watch');
    expect(getReturnOrigin()).toBeNull();
  });

  test('tracks cross-tab jumps across workouts, routes, and watch stacks', () => {
    clearReturnOrigin();
    openCrossTab({ push: () => {} }, '/workouts/records', '/settings');
    expect(consumeReturnOriginFor('records', 'routes')).toBeNull();
    expect(consumeReturnOriginFor('records', 'workouts')).toBe('/settings');

    openCrossTab({ push: () => {} }, '/routes/loop', '/workouts/record');
    expect(consumeReturnOriginFor('loop', 'routes')).toBe('/workouts/record');

    openCrossTab({ push: () => {} }, '/watch/sensors', '/workouts/record');
    expect(consumeReturnOriginFor('sensors', 'watch')).toBe('/workouts/record');
  });
});
