import { describe, it, expect, beforeEach } from 'vitest';
import {
  handleRun, handleScore, handleLeaderboard, cleanName, dayKey, weekKey, boardKey, sign, getDeps,
} from '../api/_lib/handlers.js';
import { MemoryStore, UpstashStore, createStore } from '../api/_lib/store.js';
import { createState, start, step, jump, setSlide, TICK, OBSTACLE_TYPES, PLAYER_X, displayScore } from '../src/logic.js';

const T0 = Date.UTC(2026, 11, 10, 12, 0, 0); // Thu 10 Dec 2026, 12:00 UTC

/** Play a real run with a simple bot (good for `botSeconds`, then it stops playing and is caught). */
function playRun(seed, character, botSeconds = 10) {
  const s = createState(seed, character);
  start(s);
  while (s.status === 'running' && s.tick < 120 * 60 * 5) {
    if (s.time < botSeconds) {
      const next = s.entities.filter((e) => e.kind === 'obstacle' && e.x + e.w > PLAYER_X - 40).sort((a, b) => a.x - b.x)[0];
      const dx = next ? next.x - PLAYER_X : 1e9;
      const reach = s.speed * 0.2;
      if (next && dx < reach + 20 && dx > -10) {
        if (OBSTACLE_TYPES[next.type].action === 'jump') jump(s); else setSlide(s, true);
      } else if (!next || dx > reach + 80 || next.x + next.w < PLAYER_X - 44) setSlide(s, false);
    }
    step(s, TICK);
  }
  return { seed, character, inputs: s.inputs, score: displayScore(s), seconds: s.tick * TICK, status: s.status };
}

let now, deps;
const mk = () => {
  now = T0;
  deps = { store: new MemoryStore(() => now), secret: 'test-secret', now: () => now };
};
beforeEach(mk);

async function startAndFinish(run, { playerId = 'player-0001', name = 'Tamil', character = run.character, wait = run.seconds + 1 } = {}) {
  const r = await handleRun({ method: 'POST', body: { seed: run.seed, character }, ip: '1.1.1.1' }, deps);
  expect(r.status).toBe(200);
  now += wait * 1000; // the player actually played for this long
  return handleScore({
    method: 'POST', ip: '1.1.1.1',
    body: { seed: run.seed, character, issuedAt: r.body.issuedAt, sig: r.body.sig, inputs: run.inputs, name, playerId, claimed: run.score },
  }, deps);
}

describe('names', () => {
  it('accepts normal nicknames and cleans spacing', () => {
    expect(cleanName('  Tamil   Tiger ')).toBe('Tamil Tiger');
    expect(cleanName('Raj_01')).toBe('Raj_01');
  });
  it('rejects empty, long, odd-character and rude names (even with leetspeak)', () => {
    for (const bad of ['', 'a', 'x'.repeat(17), '<script>', 'héllo', 'sh1t', 'F u c k', 5, null]) expect(cleanName(bad)).toBeNull();
  });
});

describe('board keys', () => {
  it('uses UTC day and ISO week', () => {
    expect(dayKey(T0)).toBe('2026-12-10');
    expect(weekKey(T0)).toBe('2026-W50');
    expect(weekKey(Date.UTC(2027, 0, 1))).toBe('2026-W53'); // Fri 1 Jan 2027 still belongs to ISO week 53 of 2026
    expect(weekKey(Date.UTC(2026, 11, 14))).toBe('2026-W51'); // Monday starts a new week
    expect(boardKey('man', 'day', T0)).toBe('lb:man:day:2026-12-10');
    expect(boardKey('any', 'all', T0)).toBe('lb:any:all:all');
  });
});

describe('POST /api/run', () => {
  it('signs a valid run and rejects bad input / wrong method', async () => {
    const ok = await handleRun({ method: 'POST', body: { seed: 5, character: 'man' }, ip: 'a' }, deps);
    expect(ok.body.sig).toBe(sign('test-secret', 5, 'man', T0));
    expect((await handleRun({ method: 'GET', ip: 'a' }, deps)).status).toBe(405);
    expect((await handleRun({ method: 'POST', body: { seed: -1, character: 'man' }, ip: 'a' }, deps)).status).toBe(400);
    expect((await handleRun({ method: 'POST', body: { seed: 1, character: 'dragon' }, ip: 'a' }, deps)).status).toBe(400);
  });
  it('rate limits per IP', async () => {
    let last;
    for (let i = 0; i < 61; i++) last = await handleRun({ method: 'POST', body: { seed: i, character: 'man' }, ip: 'spam' }, deps);
    expect(last.status).toBe(429);
    expect((await handleRun({ method: 'POST', body: { seed: 1, character: 'man' }, ip: 'other' }, deps)).status).toBe(200);
  });
  it('reports disabled when no store/secret is configured', async () => {
    const r = await handleRun({ method: 'POST', body: { seed: 1, character: 'man' }, ip: 'a' }, { ...deps, store: null });
    expect(r.status).toBe(503);
    expect(r.body.enabled).toBe(false);
  });
});

describe('POST /api/score (server replays the run)', () => {
  it('accepts a genuine run and stores the score computed by the server', async () => {
    const run = playRun(11, 'man');
    expect(run.status).toBe('over');
    const res = await startAndFinish(run);
    expect(res.status).toBe(200);
    expect(res.body.score).toBe(run.score);
    expect(res.body.ranks).toEqual({ day: 1, week: 1, all: 1 });
    const lb = await handleLeaderboard({ method: 'GET', query: { character: 'man', period: 'all', player: 'player-0001' } }, deps);
    expect(lb.body.entries).toEqual([{ rank: 1, name: 'Tamil', score: run.score, you: true }]);
    expect(lb.body.me).toEqual({ rank: 1, score: run.score });
  });
  it('rejects an edited input log (cheating by changing the recording)', async () => {
    const run = playRun(12, 'lady');
    const edited = { ...run, inputs: run.inputs.slice(0, Math.floor(run.inputs.length / 2)) };
    const res = await startAndFinish(edited);
    expect(res.status).toBe(422);
  });
  it('rejects an inflated claimed score', async () => {
    const run = playRun(13, 'man');
    const r = await handleRun({ method: 'POST', body: { seed: 13, character: 'man' }, ip: 'x' }, deps);
    now += (run.seconds + 1) * 1000;
    const res = await handleScore({ method: 'POST', ip: 'x', body: { seed: 13, character: 'man', issuedAt: r.body.issuedAt, sig: r.body.sig, inputs: run.inputs, name: 'Cheat', playerId: 'player-0002', claimed: run.score + 5000 } }, deps);
    expect(res.status).toBe(422);
  });
  it('rejects a forged signature, a different seed, or another character', async () => {
    const run = playRun(14, 'man');
    const r = await handleRun({ method: 'POST', body: { seed: 14, character: 'man' }, ip: 'x' }, deps);
    now += 20000;
    const base = { method: 'POST', ip: 'x', body: { seed: 14, character: 'man', issuedAt: r.body.issuedAt, sig: r.body.sig, inputs: run.inputs, name: 'Tamil', playerId: 'player-0003' } };
    expect((await handleScore({ ...base, body: { ...base.body, sig: 'f'.repeat(64) } }, deps)).status).toBe(403);
    expect((await handleScore({ ...base, body: { ...base.body, seed: 15 } }, deps)).status).toBe(403);
    expect((await handleScore({ ...base, body: { ...base.body, character: 'tiger' } }, deps)).status).toBe(403);
  });
  it('allows each run to be submitted only once', async () => {
    const run = playRun(16, 'man');
    const r = await handleRun({ method: 'POST', body: { seed: 16, character: 'man' }, ip: 'x' }, deps);
    now += (run.seconds + 1) * 1000;
    const body = { seed: 16, character: 'man', issuedAt: r.body.issuedAt, sig: r.body.sig, inputs: run.inputs, name: 'Tamil', playerId: 'player-0004' };
    expect((await handleScore({ method: 'POST', ip: 'x', body }, deps)).status).toBe(200);
    expect((await handleScore({ method: 'POST', ip: 'x', body }, deps)).status).toBe(409);
  });
  it('rejects runs submitted faster than real time', async () => {
    const run = playRun(17, 'man', 20);
    expect(run.seconds).toBeGreaterThan(8);
    const res = await startAndFinish(run, { wait: 2 });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/faster than real time/);
  });
  it('rejects expired runs', async () => {
    const run = playRun(18, 'man');
    const res = await startAndFinish(run, { wait: 4 * 3600 });
    expect(res.status).toBe(403);
  });
  it('rejects malformed input logs', async () => {
    const res = await startAndFinish({ seed: 19, character: 'man', inputs: [[999999999, 1]], seconds: 0.2, score: 1 }, { wait: 0.5 });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/bad run data/);
  });
  it('validates names and player ids', async () => {
    const run = playRun(20, 'man');
    expect((await startAndFinish(run, { name: '<b>' })).status).toBe(400);
    expect((await startAndFinish(run, { playerId: 'x' })).status).toBe(400);
  });
  it('keeps only each player’s best score per board', async () => {
    const a = playRun(21, 'man', 6), b = playRun(22, 'man', 14);
    const [lo, hi] = a.score < b.score ? [a, b] : [b, a];
    await startAndFinish(hi, { playerId: 'player-0005', name: 'Best' });
    await startAndFinish(lo, { playerId: 'player-0005', name: 'Best' });
    const lb = await handleLeaderboard({ method: 'GET', query: { character: 'man', period: 'all' } }, deps);
    expect(lb.body.entries).toHaveLength(1);
    expect(lb.body.entries[0].score).toBe(hi.score);
  });
});

describe('GET /api/leaderboard', () => {
  it('ranks several players, separates characters, and has an "any" board', async () => {
    const r1 = playRun(31, 'man', 14), r2 = playRun(32, 'man', 4), r3 = playRun(33, 'tiger', 8);
    await startAndFinish(r1, { playerId: 'player-aaaa', name: 'Alice' });
    await startAndFinish(r2, { playerId: 'player-bbbb', name: 'Bob' });
    await startAndFinish(r3, { playerId: 'player-cccc', name: 'Cat' });
    const man = (await handleLeaderboard({ method: 'GET', query: { character: 'man', period: 'all' } }, deps)).body.entries;
    expect(man.map((e) => e.name)).toEqual(r1.score >= r2.score ? ['Alice', 'Bob'] : ['Bob', 'Alice']);
    expect(man.map((e) => e.rank)).toEqual([1, 2]);
    const tiger = (await handleLeaderboard({ method: 'GET', query: { character: 'tiger', period: 'all' } }, deps)).body.entries;
    expect(tiger.map((e) => e.name)).toEqual(['Cat']);
    const any = (await handleLeaderboard({ method: 'GET', query: { character: 'any', period: 'all' } }, deps)).body.entries;
    expect(any).toHaveLength(3);
    expect(any.map((e) => e.score)).toEqual([...any.map((e) => e.score)].sort((a, b) => b - a));
  });
  it('the daily board starts fresh the next day', async () => {
    await startAndFinish(playRun(41, 'man'), { playerId: 'player-dddd', name: 'Dee' });
    expect((await handleLeaderboard({ method: 'GET', query: { period: 'day' } }, deps)).body.entries).toHaveLength(1);
    now += 24 * 3600 * 1000;
    expect((await handleLeaderboard({ method: 'GET', query: { period: 'day' } }, deps)).body.entries).toHaveLength(0);
    expect((await handleLeaderboard({ method: 'GET', query: { period: 'all' } }, deps)).body.entries).toHaveLength(1);
  });
  it('is empty-but-ok when disabled and ignores bad filters', async () => {
    const off = await handleLeaderboard({ method: 'GET', query: {} }, { ...deps, store: null });
    expect(off.body).toMatchObject({ ok: true, enabled: false, entries: [] });
    const lb = await handleLeaderboard({ method: 'GET', query: { character: 'zzz', period: 'zzz', limit: 'abc' } }, deps);
    expect(lb.body).toMatchObject({ enabled: true, character: 'any', period: 'all' });
  });
});

describe('stores', () => {
  it('createStore picks Upstash when configured, none on Vercel without config, memory locally', () => {
    expect(createStore({ UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' })).toBeInstanceOf(UpstashStore);
    expect(createStore({ KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' })).toBeInstanceOf(UpstashStore);
    expect(createStore({ VERCEL: '1' })).toBeNull();
    expect(createStore({})).toBeInstanceOf(MemoryStore);
    expect(getDeps({ VERCEL: '1' }).secret).toBeNull();
  });
  it('UpstashStore sends the right Redis commands over REST', async () => {
    const calls = [];
    const fake = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, auth: init.headers.Authorization, body });
      const result = url.endsWith('/pipeline') ? body.map(() => ({ result: 1 })) : body[0] === 'ZRANGE' ? ['p1', '300', 'p2', '200'] : body[0] === 'SET' ? 'OK' : 7;
      return { ok: true, json: async () => (url.endsWith('/pipeline') ? result : { result }) };
    };
    const s = new UpstashStore('https://r.upstash.io/', 'tok', fake);
    expect(await s.zrevrange('k', 0, 9)).toEqual([{ member: 'p1', score: 300 }, { member: 'p2', score: 200 }]);
    expect(await s.setNX('u', 60)).toBe(true);
    await s.zaddMax('k', 'p1', 300, 100);
    expect(await s.incr('rl', 60)).toBe(1);
    expect(calls[0]).toMatchObject({ url: 'https://r.upstash.io', auth: 'Bearer tok', body: ['ZRANGE', 'k', 0, 9, 'REV', 'WITHSCORES'] });
    expect(calls[2].body).toEqual([['ZADD', 'k', 'GT', 300, 'p1'], ['EXPIRE', 'k', 100]]);
  });
});

import { createStore as _cs, UpstashStore as _US } from '../api/_lib/store.js';
describe('env values pasted with quotes', () => {
  it('still builds a working Upstash store', () => {
    const st = _cs({ KV_REST_API_URL: '"https://x.upstash.io"', KV_REST_API_TOKEN: " 'tok' ", VERCEL: '1' });
    expect(st).toBeInstanceOf(_US);
    expect(st.url).toBe('https://x.upstash.io');
  });
});
