import { describe, expect, test } from 'bun:test';

import {
  DEFAULT_TODAY_CARDS,
  getCardSize,
  isDefaultTodayCards,
  moveTodayCard,
  parseTodayCards,
  setTodayCardHidden,
  setTodayCardSize,
  TODAY_CARD_IDS,
} from './todayCards';

describe('todayCardsStore', () => {
  test('normalizes partial or invalid persisted lists', () => {
    expect(parseTodayCards(null)).toBe(DEFAULT_TODAY_CARDS);
    const parsed = parseTodayCards(JSON.stringify({ order: ['sleep', 'nope', 'heart'], hidden: ['spo2', 'bogus'] }));
    expect(parsed.order.slice(0, 2)).toEqual(['sleep', 'heart']);
    expect(parsed.order.length).toBe(TODAY_CARD_IDS.length);
    expect(parsed.hidden).toEqual(['spo2']);
  });

  test('hides, reorders, and resizes cards cleanly', () => {
    const hidden = setTodayCardHidden(DEFAULT_TODAY_CARDS, 'weight', true);
    expect(hidden.hidden).toEqual(['weight']);
    expect(isDefaultTodayCards(hidden)).toBe(false);

    const moved = moveTodayCard(DEFAULT_TODAY_CARDS, 'sleep', -1);
    expect(moved.order.indexOf('sleep')).toBe(DEFAULT_TODAY_CARDS.order.indexOf('sleep') - 1);

    const resized = setTodayCardSize(DEFAULT_TODAY_CARDS, 'heart', { span: 'full', height: 'tall' });
    expect(getCardSize(resized, 'heart')).toEqual({ span: 'full', height: 'tall' });
    expect(isDefaultTodayCards(resized)).toBe(false);
  });
});
