import { describe, it, expect } from 'vitest';
import { createAnalytics, CONSENT_KEY } from '../src/analytics.js';

function fakeEnv() {
  const data = {};
  const scripts = [];
  return {
    win: {},
    doc: { createElement: () => ({}), head: { appendChild: (s) => scripts.push(s) } },
    storage: { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } },
    data, scripts,
  };
}
const calls = (win) => (win.dataLayer ?? []).map((a) => Array.from(a));

describe('Google Analytics wrapper', () => {
  it('does nothing without a Measurement ID', () => {
    const env = fakeEnv();
    const ga = createAnalytics({ id: undefined, ...env });
    expect(ga.enabled).toBe(false);
    expect(ga.needsAnswer()).toBe(false);
    ga.grant();
    expect(ga.track('game_start')).toBe(false);
    expect(env.scripts).toHaveLength(0);
    expect(env.win.dataLayer).toBeUndefined();
  });
  it('ignores malformed IDs', () => {
    for (const id of ['', 'UA-1234', 'G-', 'G-!!', '<script>', null]) expect(createAnalytics({ id, ...fakeEnv() }).enabled).toBe(false);
  });
  it('asks first, and sends nothing before consent', () => {
    const env = fakeEnv();
    const ga = createAnalytics({ id: 'G-ABCD1234', ...env });
    expect(ga.enabled).toBe(true);
    expect(ga.needsAnswer()).toBe(true);
    expect(ga.track('game_start', { character: 'man' })).toBe(false);
    ga.init();
    expect(env.scripts).toHaveLength(0);
    expect(env.win.dataLayer).toBeUndefined();
  });
  it('loads gtag.js once and sends events after the visitor accepts', () => {
    const env = fakeEnv();
    const ga = createAnalytics({ id: 'G-ABCD1234', ...env });
    ga.grant();
    expect(env.data[CONSENT_KEY]).toBe('granted');
    expect(env.scripts).toHaveLength(1);
    expect(env.scripts[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-ABCD1234');
    expect(ga.track('game_over', { score: 120, character: 'lady' })).toBe(true);
    ga.track('pause');
    expect(env.scripts).toHaveLength(1);
    const c = calls(env.win);
    expect(c[0]).toEqual(['consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
    expect(c.map((x) => x[0])).toEqual(['consent', 'js', 'config', 'event', 'event']);
    expect(c[3]).toEqual(['event', 'game_over', { score: 120, character: 'lady' }]);
  });
  it('remembers consent across visits (init loads without asking again)', () => {
    const env = fakeEnv();
    env.data[CONSENT_KEY] = 'granted';
    const ga = createAnalytics({ id: 'G-ABCD1234', ...env });
    expect(ga.needsAnswer()).toBe(false);
    ga.init();
    expect(env.scripts).toHaveLength(1);
  });
  it('declining sends nothing, and revoking later stops further events', () => {
    const a = fakeEnv();
    const no = createAnalytics({ id: 'G-ABCD1234', ...a });
    no.deny();
    expect(no.track('x')).toBe(false);
    expect(a.scripts).toHaveLength(0);
    expect(no.needsAnswer()).toBe(false);

    const b = fakeEnv();
    const ga = createAnalytics({ id: 'G-ABCD1234', ...b });
    ga.grant();
    ga.deny();
    expect(ga.track('x')).toBe(false);
    expect(calls(b.win).at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
  });
  it('survives unavailable storage', () => {
    const env = fakeEnv();
    env.storage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const ga = createAnalytics({ id: 'G-ABCD1234', ...env });
    expect(() => { ga.init(); ga.grant(); ga.deny(); ga.track('x'); }).not.toThrow();
  });
});
