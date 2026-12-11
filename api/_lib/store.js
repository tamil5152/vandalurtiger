// Storage for the leaderboard. Two interchangeable implementations with the same async API:
//  - UpstashStore: Redis over HTTPS (production on Vercel). Sorted sets are a perfect fit for leaderboards.
//  - MemoryStore: in-process (local dev and tests).

export class MemoryStore {
  constructor(now = () => Date.now()) {
    this.now = now;
    this.kv = new Map(); // key -> { value, exp }
    this.z = new Map(); // key -> Map(member -> score)
    this.h = new Map(); // key -> Map(field -> value)
  }
  _live(key) {
    const e = this.kv.get(key);
    if (e && e.exp && e.exp <= this.now()) { this.kv.delete(key); return null; }
    return e ?? null;
  }
  async incr(key, ttlSec) {
    const e = this._live(key);
    const value = (e?.value ?? 0) + 1;
    this.kv.set(key, { value, exp: e?.exp ?? this.now() + ttlSec * 1000 });
    return value;
  }
  async setNX(key, ttlSec) {
    if (this._live(key)) return false;
    this.kv.set(key, { value: 1, exp: this.now() + ttlSec * 1000 });
    return true;
  }
  async zaddMax(key, member, score) {
    const m = this.z.get(key) ?? new Map();
    if (!m.has(member) || m.get(member) < score) m.set(member, score);
    this.z.set(key, m);
  }
  _sorted(key) {
    const m = this.z.get(key) ?? new Map();
    return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1));
  }
  async zrevrange(key, start, stop) {
    return this._sorted(key).slice(start, stop + 1).map(([member, score]) => ({ member, score }));
  }
  async zrevrank(key, member) {
    const i = this._sorted(key).findIndex(([m]) => m === member);
    return i < 0 ? null : i;
  }
  async zscore(key, member) {
    return this.z.get(key)?.get(member) ?? null;
  }
  async hset(key, field, value) {
    const m = this.h.get(key) ?? new Map();
    m.set(field, value);
    this.h.set(key, m);
  }
  async hmget(key, fields) {
    const m = this.h.get(key);
    return fields.map((f) => m?.get(f) ?? null);
  }
}

export class UpstashStore {
  constructor(url, token, fetchImpl = globalThis.fetch) {
    this.url = url.replace(/\/$/, '');
    this.token = token;
    this.fetch = fetchImpl;
  }
  async _cmd(args) {
    const r = await this.fetch(this.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(`redis: ${j.error ?? r.status}`);
    return j.result;
  }
  async _pipe(cmds) {
    const r = await this.fetch(`${this.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`redis: ${r.status}`);
    return j.map((x) => { if (x.error) throw new Error(`redis: ${x.error}`); return x.result; });
  }
  async incr(key, ttlSec) {
    const [n] = await this._pipe([['INCR', key], ['EXPIRE', key, ttlSec, 'NX']]);
    return n;
  }
  async setNX(key, ttlSec) {
    return (await this._cmd(['SET', key, '1', 'EX', ttlSec, 'NX'])) === 'OK';
  }
  async zaddMax(key, member, score, ttlSec) {
    const cmds = [['ZADD', key, 'GT', score, member]];
    if (ttlSec) cmds.push(['EXPIRE', key, ttlSec]);
    await this._pipe(cmds);
  }
  async zrevrange(key, start, stop) {
    const flat = (await this._cmd(['ZRANGE', key, start, stop, 'REV', 'WITHSCORES'])) ?? [];
    const out = [];
    for (let i = 0; i < flat.length; i += 2) out.push({ member: flat[i], score: Number(flat[i + 1]) });
    return out;
  }
  async zrevrank(key, member) {
    const r = await this._cmd(['ZREVRANK', key, member]);
    return r === null ? null : Number(r);
  }
  async zscore(key, member) {
    const r = await this._cmd(['ZSCORE', key, member]);
    return r === null ? null : Number(r);
  }
  async hset(key, field, value) {
    await this._cmd(['HSET', key, field, value]);
  }
  async hmget(key, fields) {
    if (!fields.length) return [];
    return this._cmd(['HMGET', key, ...fields]);
  }
}

/**
 * Pick a store from environment variables.
 *  - Upstash credentials present -> UpstashStore
 *  - running on Vercel without credentials -> null (leaderboard disabled; in-memory would lose data between invocations)
 *  - anywhere else (local dev, tests) -> shared MemoryStore
 */
let memory = null;
/** Env values are sometimes pasted with surrounding quotes or spaces; strip them. */
export const cleanEnv = (v) => (typeof v === 'string' ? v.trim().replace(/^["'`]+|["'`]+$/g, '').trim() : v);

export function createStore(env = process.env) {
  const url = cleanEnv(env.UPSTASH_REDIS_REST_URL) || cleanEnv(env.KV_REST_API_URL);
  const token = cleanEnv(env.UPSTASH_REDIS_REST_TOKEN) || cleanEnv(env.KV_REST_API_TOKEN);
  if (url && token) return new UpstashStore(url, token);
  if (env.VERCEL) return null;
  return (memory ??= new MemoryStore());
}
