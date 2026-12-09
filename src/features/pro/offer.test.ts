import { describe, expect, test } from 'bun:test';

import type { Platform } from '@/features/onboarding/flow';
import { applyLocale, t } from '@/i18n';

import {
  dismissalExpired,
  DISMISS_MS,
  JOYOROGO_APP_URL,
  openProUpgrade,
  PRO_PAYWALL_ROUTE,
  type ProUpgradeAction,
  type ProUpgradeOpeners,
  proUpgradeAction,
  type Distribution,
  type ProMoment,
} from './offer';

/** The action of a build that links out; the paywall has no link. */
const linked = (action: ProUpgradeAction) => {
  if (action.kind === 'paywall') throw new Error('the paywall has no link');
  return action;
};

const MOMENTS: ProMoment[] = ['coach-chat', 'coach', 'coach-today', 'cloud', 'workout', 'koneksi', 'family', 'onboarding', 'onboarding-cloud'];

describe('proUpgradeAction: store rules per platform and distribution', () => {
  test('never returns any JoyoRogo URL on any platform or distribution', () => {
    for (const moment of MOMENTS) {
      expect(proUpgradeAction('android', 'play', moment)).toEqual({ kind: 'paywall', showPrice: false });
      expect(proUpgradeAction('ios', 'play', moment)).toEqual({ kind: 'paywall', showPrice: false });
      expect(proUpgradeAction('ios', 'sideload', moment)).toEqual({ kind: 'paywall', showPrice: false });
      expect(proUpgradeAction('android', 'sideload', moment)).toEqual({ kind: 'web', showPrice: true, primaryUrl: '', appUrl: '' });
      expect(JSON.stringify(proUpgradeAction('android', 'sideload', moment))).not.toContain('joyorogo');
    }
  });
});

describe('openProUpgrade', () => {
  const fakeOpen = () => {
    const tried: string[] = [];
    let paywall = 0;
    const openers: ProUpgradeOpeners = {
      open: async (url: string) => {
        tried.push(url);
      },
      showPaywall: () => {
        paywall += 1;
      },
    };
    return { tried, openers, paywalls: () => paywall };
  };

  test('never opens external JoyoRogo URLs or billing when disabled', async () => {
    for (const platform of ['ios', 'android'] as Platform[]) {
      const { tried, openers, paywalls } = fakeOpen();
      expect(await openProUpgrade(proUpgradeAction(platform, 'play', 'cloud'), openers)).toBe(true);
      expect(paywalls()).toBe(1);
      expect(tried).toEqual([]);
    }
    expect(PRO_PAYWALL_ROUTE).toBe('/pro');
    expect(JOYOROGO_APP_URL).toBe('');
    void linked;
  });
});

describe('dismissal', () => {
  const now = 1_800_000_000_000;
  test('never dismissed or garbage: shows', () => {
    expect(dismissalExpired(null, now)).toBe(true);
    expect(dismissalExpired(Number.NaN, now)).toBe(true);
  });
  test('hidden for two weeks, then shows again', () => {
    expect(dismissalExpired(now - 1000, now)).toBe(false);
    expect(dismissalExpired(now - DISMISS_MS + 1, now)).toBe(false);
    expect(dismissalExpired(now - DISMISS_MS, now)).toBe(true);
  });
  test('a clock set back does not hide the card for good', () => {
    expect(dismissalExpired(now + 1000, now)).toBe(true);
  });
});

describe('copy', () => {
  test('every moment has text in both languages, the button reads "Upgrade ke Pro" and no moment text has an em dash or a price', () => {
    for (const locale of ['id', 'en'] as const) {
      applyLocale(locale);
      for (const moment of MOMENTS) {
        const body = t(`pro:upgrade.moment.${moment}`);
        expect(body.length).toBeGreaterThan(20);
        expect(body).not.toContain('\u2014');
        expect(body).not.toMatch(/Rp\s?\d/);
      }
    }
    applyLocale('id');
    expect(t('pro:upgrade.cta')).toBe('Upgrade ke Pro');
    expect(t('pro:upgrade.title')).toBe('Upgrade ke Pro');
    expect(t('pro:upgrade.later')).toBe('Nanti');
  });
});
