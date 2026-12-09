import { describe, expect, test } from 'bun:test';

import type { ByokAccess } from './access';
import { joyoAiDestination, type ChatSeed, type OpenState } from './open';

const ready: ByokAccess = { ok: true, provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'm' };
const blocked: ByokAccess = { ok: false, reason: 'noProvider' };
const seed: ChatSeed = { seed: 'workout', ref: 'w:1729500000', label: 'Lari 21 Okt' };
const state = (over: Partial<OpenState>): OpenState => ({ settings: { engine: 'byok', provider: null }, access: blocked, coachAccess: 'pro', ...over });

describe('where a CoHealth AI shortcut leads (BYOK-only)', () => {
  test('without an own key: the setup screen', () => {
    expect(joyoAiDestination(state({}))).toEqual({ pathname: '/settings/ai-setup' });
    expect(joyoAiDestination(state({ coachAccess: 'signedOut' }), seed)).toEqual({ pathname: '/settings/ai-setup' });
  });
  test('own key ready and chosen: the chat, seed passed as params', () => {
    expect(joyoAiDestination(state({ settings: { engine: 'byok', provider: 'openrouter' }, access: ready }))).toEqual({ pathname: '/joyo/chat' });
    expect(joyoAiDestination(state({ settings: { engine: 'byok', provider: 'openrouter' }, access: ready }), seed)).toEqual({
      pathname: '/joyo/chat',
      params: { seed: 'workout', ref: 'w:1729500000', label: 'Lari 21 Okt' },
    });
  });
  test('own key ready even if legacy rogo engine was saved: still opens chat', () => {
    expect(joyoAiDestination(state({ settings: { engine: 'rogo', provider: 'openrouter' }, access: ready, coachAccess: 'free' }))).toEqual({
      pathname: '/joyo/chat',
    });
  });
  test('own key blocked by minor gate: setup explains age restriction', () => {
    expect(joyoAiDestination(state({ settings: { engine: 'byok', provider: 'openai' }, access: { ok: false, reason: 'minor' } }))).toEqual({ pathname: '/settings/ai-setup' });
  });
  test('own key blocked for consent/provider while provider chosen: opens setup screen', () => {
    expect(joyoAiDestination(state({ settings: { engine: 'byok', provider: 'openai' }, access: { ok: false, reason: 'noConsent' } }))).toEqual({
      pathname: '/settings/ai-setup',
    });
  });
  test('still reading the age: the chat opens and shows its checking state', () => {
    expect(joyoAiDestination(state({ access: null }))).toEqual({ pathname: '/joyo/chat' });
  });
});
