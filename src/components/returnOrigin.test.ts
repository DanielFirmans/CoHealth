import { describe, expect, test } from 'bun:test';

import {
  clearReturnOrigin,
  consumeReturnOriginFor,
  getReturnOrigin,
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
    expect(getReturnOrigin()).toEqual({ tab: '/watch', entry: 'notifications' });

    // Deeper screen under notifications should pop normally and keep origin intact.
    expect(consumeReturnOriginFor('notification-apps')).toBeNull();
    expect(getReturnOrigin()).toEqual({ tab: '/watch', entry: 'notifications' });

    // Leaving notifications returns directly to Devices and clears origin.
    expect(consumeReturnOriginFor('notifications')).toBe('/watch');
    expect(getReturnOrigin()).toBeNull();
  });
});
