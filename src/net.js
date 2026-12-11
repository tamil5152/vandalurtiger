// Tiny client for the leaderboard API. Every call fails soft: if the network or server is unavailable the game
// still plays, the score just can't be ranked.

const PID_KEY = 'puli.pid';
export const NAME_KEY = 'puli.name';

const store = () => { try { return localStorage; } catch { return null; } };

/** Anonymous random id for this browser (no accounts, nothing personal). */
export function playerId() {
  const s = store();
  let id = s?.getItem(PID_KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = globalThis.crypto?.randomUUID?.() ?? `p-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    try { s?.setItem(PID_KEY, id); } catch { /* private mode: id lasts for this page only */ }
  }
  return id;
}

export function savedName() {
  try { return store()?.getItem(NAME_KEY) ?? ''; } catch { return ''; }
}
export function saveName(name) {
  try { store()?.setItem(NAME_KEY, name); } catch { /* ignore */ }
}

async function call(path, { method = 'GET', body, timeout = 8000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    let data = null;
    try { data = await res.json(); } catch { /* not json */ }
    return { ok: res.ok && data?.ok !== false, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

/** Ask the server to sign this run's start. Resolves to { issuedAt, sig } or null (offline / disabled). */
export async function startRun(seed, character) {
  const r = await call('/api/run', { method: 'POST', body: { seed, character } });
  return r.ok && r.data?.sig ? { issuedAt: r.data.issuedAt, sig: r.data.sig } : null;
}

/** Submit a finished run. The server replays it and decides the score. */
export async function submitRun({ seed, character, token, inputs, name, score }) {
  const r = await call('/api/score', {
    method: 'POST',
    body: { seed, character, issuedAt: token.issuedAt, sig: token.sig, inputs, name, playerId: playerId(), claimed: score },
    timeout: 15000,
  });
  if (r.ok) return { ok: true, ...r.data };
  return { ok: false, error: r.data?.error ?? (r.status === 0 ? 'Could not reach the server' : 'Submit failed') };
}

export async function fetchBoard(character = 'any', period = 'all') {
  const q = new URLSearchParams({ character, period, limit: '10', player: playerId() });
  const r = await call(`/api/leaderboard?${q}`);
  if (!r.ok || !r.data) return { enabled: false, entries: [], me: null, error: true };
  return r.data;
}

/** Is the leaderboard available at all? (false on a plain static host or when not configured) */
export async function leaderboardEnabled() {
  const b = await fetchBoard('any', 'all');
  return !!b.enabled;
}
