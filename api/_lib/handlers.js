// Framework-free request handlers for the leaderboard API. Each takes plain data and returns { status, body },
// so they can be unit-tested directly and wrapped by Vercel functions (api/*.js) or the local dev server.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { CHARACTERS, isCharacter, verifyRun, TICK } from '../../src/logic.js';
import { createStore, cleanEnv } from './store.js';

export const BOARD_CHARACTERS = ['any', ...Object.keys(CHARACTERS)];
export const PERIODS = ['day', 'week', 'all'];
const RUN_MAX_AGE_MS = 3 * 60 * 60 * 1000;
const DAY_TTL = 3 * 24 * 3600;
const WEEK_TTL = 16 * 24 * 3600;

export function getDeps(env = process.env) {
  return {
    store: createStore(env),
    secret: cleanEnv(env.RUN_SIGNING_SECRET) || (env.VERCEL ? null : 'dev-only-secret'),
    now: () => Date.now(),
  };
}

// ---------- helpers ----------

export function sign(secret, seed, character, issuedAt) {
  return createHmac('sha256', secret).update(`${seed}|${character}|${issuedAt}`).digest('hex');
}
function sameSig(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** UTC day key, e.g. "2026-12-11". */
export const dayKey = (now) => new Date(now).toISOString().slice(0, 10);
/** ISO-8601 week key, e.g. "2026-W50" (weeks start on Monday, UTC). */
export function weekKey(now) {
  const t = new Date(now);
  const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow); // the Thursday of this week decides which year it belongs to
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
export function boardKey(character, period, now) {
  const p = period === 'day' ? dayKey(now) : period === 'week' ? weekKey(now) : 'all';
  return `lb:${character}:${period}:${p}`;
}

const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'asshole', 'nigg', 'porn', 'rape', 'whore', 'slut', 'dick', 'pussy'];
/** Returns a cleaned nickname or null if it is not acceptable. */
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16 || !/^[A-Za-z0-9 ._-]+$/.test(name)) return null;
  const flat = name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/\$/g, 's');
  if (BLOCKED.some((w) => flat.includes(w))) return null;
  return name;
}

const isPlayerId = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);
const fail = (status, error) => ({ status, body: { ok: false, error } });
const disabled = () => ({ status: 503, body: { ok: false, enabled: false, error: 'Leaderboard is not configured' } });

async function limited(deps, key, max, windowSec) {
  return (await deps.store.incr(key, windowSec)) > max;
}

// ---------- POST /api/run ----------
// Called when a game starts. Signs (seed, character, start time) so the server can later prove the run was
// really started here, and measure how long it was allowed to take.
export async function handleRun({ method, body, ip }, deps) {
  if (method !== 'POST') return fail(405, 'Use POST');
  if (!deps.store || !deps.secret) return disabled();
  const seed = body?.seed;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !isCharacter(body?.character)) return fail(400, 'Bad run');
  if (await limited(deps, `rl:run:${ip}`, 60, 60)) return fail(429, 'Too many runs, slow down');
  const issuedAt = deps.now();
  return { status: 200, body: { ok: true, issuedAt, sig: sign(deps.secret, seed, body.character, issuedAt) } };
}

// ---------- POST /api/score ----------
export async function handleScore({ method, body, ip }, deps) {
  if (method !== 'POST') return fail(405, 'Use POST');
  if (!deps.store || !deps.secret) return disabled();
  const b = body ?? {};
  if (await limited(deps, `rl:score:${ip}`, 20, 60)) return fail(429, 'Too many submissions, slow down');

  const name = cleanName(b.name);
  if (!name) return fail(400, 'Name must be 2-16 letters, numbers, spaces or . _ -');
  if (!isPlayerId(b.playerId)) return fail(400, 'Bad player id');
  if (!Number.isInteger(b.seed) || !isCharacter(b.character) || !Number.isFinite(b.issuedAt)) return fail(400, 'Bad run');

  // 1. was this run really started by us, and recently?
  if (!sameSig(b.sig, sign(deps.secret, b.seed, b.character, b.issuedAt))) return fail(403, 'Run signature is invalid');
  const age = deps.now() - b.issuedAt;
  if (age < 0 || age > RUN_MAX_AGE_MS) return fail(403, 'This run has expired');

  // 2. one submission per run
  if (!(await deps.store.setNX(`used:${b.sig}`, RUN_MAX_AGE_MS / 1000 + 600))) return fail(409, 'This run was already submitted');

  // 3. replay the whole game on the server: the score is whatever the replay says
  const res = verifyRun({ seed: b.seed, character: b.character, inputs: b.inputs });
  if (!res.valid) return fail(422, `Run rejected: ${res.reason}`);
  // 4. you cannot play 10 minutes of game in 10 seconds
  if (res.seconds > age / 1000 + 3) return fail(422, 'Run rejected: faster than real time');
  // 5. what the browser claimed must match what the server computed
  if (Number.isFinite(b.claimed) && Math.abs(b.claimed - res.score) > Math.max(3, res.score * 0.02)) return fail(422, 'Run rejected: score mismatch');

  const now = deps.now();
  await deps.store.hset('lb:names', b.playerId, name);
  const keys = [];
  for (const ch of [b.character, 'any']) {
    keys.push([boardKey(ch, 'all', now), null], [boardKey(ch, 'week', now), WEEK_TTL], [boardKey(ch, 'day', now), DAY_TTL]);
  }
  for (const [key, ttl] of keys) await deps.store.zaddMax(key, b.playerId, res.score, ttl);

  const ranks = {};
  for (const period of PERIODS) {
    const r = await deps.store.zrevrank(boardKey(b.character, period, now), b.playerId);
    ranks[period] = r === null ? null : r + 1;
  }
  return { status: 200, body: { ok: true, score: res.score, seconds: Math.round(res.seconds), ranks } };
}

// ---------- GET /api/leaderboard ----------
export async function handleLeaderboard({ method, query }, deps) {
  if (method !== 'GET') return fail(405, 'Use GET');
  if (!deps.store) return { status: 200, body: { ok: true, enabled: false, entries: [], me: null } };
  const character = BOARD_CHARACTERS.includes(query?.character) ? query.character : 'any';
  const period = PERIODS.includes(query?.period) ? query.period : 'all';
  const limit = Math.min(20, Math.max(1, parseInt(query?.limit ?? '10', 10) || 10));
  const key = boardKey(character, period, deps.now());

  const top = await deps.store.zrevrange(key, 0, limit - 1);
  const names = await deps.store.hmget('lb:names', top.map((t) => t.member));
  const entries = top.map((t, i) => ({ rank: i + 1, name: names[i] ?? 'Player', score: t.score, you: query?.player === t.member }));

  let me = null;
  if (isPlayerId(query?.player)) {
    const rank = await deps.store.zrevrank(key, query.player);
    if (rank !== null) me = { rank: rank + 1, score: await deps.store.zscore(key, query.player) };
  }
  return { status: 200, body: { ok: true, enabled: true, character, period, entries, me } };
}

/** Route a request by path (used by the local dev/preview server). */
export async function route(path, req, deps) {
  if (path === '/api/run') return handleRun(req, deps);
  if (path === '/api/score') return handleScore(req, deps);
  if (path === '/api/leaderboard') return handleLeaderboard(req, deps);
  return fail(404, 'Not found');
}

export { TICK };
