import {
  createState, start, step, jump, setSlide, displayScore, loadBest, saveBest,
  serialize, restore, TICK, MAX_GAP, CATCH_GAP, CHARACTERS, DEFAULT_CHARACTER, isCharacter, PERFECT_BONUS,
} from './logic.js';
import { startRun, submitRun, fetchBoard, leaderboardEnabled, savedName, saveName } from './net.js';
import { inject as injectVercelAnalytics } from '@vercel/analytics';
import { createAnalytics } from './analytics.js';
import { drawPreview } from './characters.js';
import { advance, chase, nextStage } from './daynight.js';
import { draw } from './render.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false }); // opaque: cheaper to put on screen
const $ = (id) => document.getElementById(id);
const el = {
  hud: $('hud'), menu: $('menu'), over: $('over'), touch: $('touch'), pause: $('pause'), countdown: $('countdown'),
  score: $('score'), best: $('best'), meter: $('meter'), fill: $('meter-fill'), meterM: $('meter-m'),
  finalScore: $('final-score'), finalBest: $('final-best'), mute: $('mute'),
  board: $('board'), consent: $('consent'),
  pauseTitle: $('pause-title'), pauseMsg: $('pause-msg'), pauseScore: $('pause-score'),
};

const SAVE_KEY = 'puli.save';
const CHAR_KEY = 'puli.char';
const RESUME_COUNTDOWN = 3; // seconds shown before play continues

const analytics = createAnalytics({ id: window.__GA_ID__ ?? import.meta.env?.VITE_GA_MEASUREMENT_ID });
analytics.init();
// Vercel Web Analytics: cookie-less page-view counting (no personal data), so it needs no consent banner.
// Only on the real site: skipped on localhost so development and tests stay clean.
if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) injectVercelAnalytics();

const audio = createAudio();
const effects = createFx();
const cards = [...document.querySelectorAll('.char')];
const previews = cards.map((b) => ({ id: b.dataset.char, ctx: b.querySelector('canvas').getContext('2d'), w: 260, h: 130 }));

function loadChar() {
  try { const id = localStorage.getItem(CHAR_KEY); return isCharacter(id) ? id : DEFAULT_CHARACTER; } catch { return DEFAULT_CHARACTER; }
}
let selectedChar = loadChar();
let state = createState(undefined, selectedChar);
let best = loadBest(localStorage);
let shake = 0;
let last = performance.now();
let clock = 0; // animation clock; frozen while paused
let sinceSave = 0;
let acc = 0; // leftover frame time, simulated in fixed ticks
let runToken = null; // server-signed start of the current run (null = offline / unranked)
let lastRun = null; // the finished run, kept for submitting to the leaderboard
let boardOn = false; // is the leaderboard available on this host?

// pause handling
let paused = false;
let pauseReason = null; // 'auto' (tab hidden / window blurred) | 'manual' | 'restored'
let countdown = 0; // > 0 while the 3-2-1 is showing

// day / night cycle. `phaseTarget` is where the clock is; `phase` eases towards it.
let phaseTarget = 0;
let phase = 0;
let games = 0;

el.best.textContent = best;

const SUBS = {
  man: 'The Vandalur tiger is right behind you. Run, machan, run!',
  lady: 'The Vandalur tiger is right behind you. Run for your life!',
  tiger: 'A wild temple elephant is stomping behind you. Run, tiger, run!',
  cheetah: 'A hungry cheetah is closing in. Run faster than ever, machan!',
};
function selectChar(id, persist = true) {
  if (!isCharacter(id)) return;
  selectedChar = id;
  for (const b of cards) b.setAttribute('aria-checked', String(b.dataset.char === id));
  const chaser = CHARACTERS[id].chaserName;
  $('menu-sub').textContent = SUBS[id];
  $('chaser-label').textContent = `${chaser[0].toUpperCase()}${chaser.slice(1)} distance`;
  if (persist) { try { localStorage.setItem(CHAR_KEY, id); } catch { /* ignore */ } analytics.track('character_select', { character: id }); }
}
for (const b of cards) b.addEventListener('click', () => selectChar(b.dataset.char));
selectChar(selectedChar, false);

// ---------- save / restore (survives tab discards and reloads) ----------
function saveGame() {
  try {
    if (state.status !== 'running') return;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ run: serialize(state), phaseTarget, token: runToken }));
  } catch { /* storage full or unavailable: ignore */ }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    const s = raw && restore(raw.run);
    if (!s) return null;
    const t = raw.token;
    const token = t && Number.isFinite(t.issuedAt) && typeof t.sig === 'string' ? { issuedAt: t.issuedAt, sig: t.sig } : null;
    return { state: s, phaseTarget: Number.isFinite(raw.phaseTarget) ? raw.phaseTarget : 0, token };
  } catch {
    return null;
  }
}

// ---------- screens ----------
function showPause(title, msg) {
  el.pauseTitle.textContent = title;
  el.pauseMsg.firstChild.textContent = msg + ' ';
  el.pauseScore.textContent = displayScore(state);
  el.pause.hidden = false;
  el.countdown.hidden = true;
}

function pauseGame(reason) {
  if (state.status !== 'running') return;
  if (paused && countdown <= 0) return; // already paused
  paused = true;
  pauseReason = reason;
  countdown = 0;
  setSlide(state, false); // key releases while away would be missed
  audio.suspend();
  saveGame();
  showPause(reason === 'manual' ? 'Paused' : 'Game paused', 'Your run is safe. Score');
  analytics.track('pause', { reason, character: state.character });
}

function startCountdown() {
  if (!paused || countdown > 0 || state.status !== 'running') return;
  countdown = RESUME_COUNTDOWN;
  el.pause.hidden = true;
  el.countdown.hidden = false;
  el.countdown.textContent = String(RESUME_COUNTDOWN);
  audio.resume();
  analytics.track('resume', { character: state.character });
}

function finishCountdown() {
  countdown = 0;
  paused = false;
  pauseReason = null;
  el.countdown.hidden = true;
  last = performance.now();
}

function hidePauseUi() {
  paused = false;
  pauseReason = null;
  countdown = 0;
  el.pause.hidden = true;
  el.countdown.hidden = true;
}

function begin() {
  audio.unlock();
  shown.clear(); // the HUD starts again from scratch
  lastHud = 0;
  effects.clear();
  hidePauseUi();
  clearSave();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  state = createState(seed, selectedChar);
  start(state);
  acc = 0;
  runToken = null;
  lastRun = null;
  // ask the server to sign this run in the background; play starts immediately either way
  if (boardOn) startRun(seed, selectedChar).then((t) => { if (state.seed === seed) runToken = t; });
  analytics.track('game_start', { character: selectedChar, ranked: boardOn });
  // every replay moves the sky on to the next stage: day -> dusk -> night -> dawn -> day
  if (games > 0) phaseTarget = nextStage(phaseTarget);
  games++;
  best = loadBest(localStorage);
  el.best.textContent = best;
  placeChars(el.menu);
  el.menu.hidden = true;
  el.over.hidden = true;
  el.hud.hidden = false;
  el.touch.hidden = false;
  audio.play('start');
}

const charsBox = $('chars');
function placeChars(screen) {
  screen.insertBefore(charsBox, screen.querySelector('.menu-actions'));
}

function finish() {
  clearSave();
  $('over-title').textContent = `The ${CHARACTERS[state.character].chaserName} caught you!`;
  best = saveBest(localStorage, displayScore(state));
  el.finalScore.textContent = displayScore(state);
  el.finalBest.textContent = best;
  el.best.textContent = best;
  placeChars(el.over);
  el.over.hidden = false;
  el.touch.hidden = true;
  lastRun = { seed: state.seed, character: state.character, inputs: state.inputs, score: displayScore(state), token: runToken };
  prepareSubmitForm();
  analytics.track('game_over', {
    character: state.character, score: displayScore(state), duration_s: Math.round(state.tick * TICK),
    pickups: state.pickups, hits: state.hits, cause: state.overReason ?? 'caught',
  });
}

function doJump() {
  if (state.status === 'running' && !paused && jump(state)) audio.play('jump');
}

// ---------- Page Visibility API ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseGame('auto');
  } else if (paused && pauseReason === 'auto') {
    startCountdown(); // welcome back: 3-2-1 then continue exactly where we left off
  }
});
// Alt-tabbing to another window keeps the tab "visible", so pause on blur as well.
window.addEventListener('blur', () => pauseGame('auto'));
window.addEventListener('focus', () => {
  if (!document.hidden && paused && pauseReason === 'auto') startCountdown();
});
// Persist the run whenever the page is going away (reload, close, mobile tab discard).
window.addEventListener('pagehide', saveGame);

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.code;
  if (e.target?.closest?.('input, textarea')) return; // typing a name: not game controls
  // keyboard-activating the support link or a HUD button must not also jump or start a run
  if (e.target?.closest?.('a.bmc, a.howto, #pause-btn, #mute') && (k === 'Enter' || k === 'Space')) return;
  if (!el.board.hidden) { if (k === 'Escape') closeBoard(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') {
    if (state.status === 'running' && paused) startCountdown();
    else if (state.status !== 'running') begin();
    else doJump();
  } else if (k === 'ArrowDown' || k === 'KeyS') {
    setSlide(state, true);
  } else if (k === 'Enter' && state.status !== 'running') {
    begin();
  } else if (k === 'KeyP' || k === 'Escape') {
    if (state.status === 'running') {
      if (paused) startCountdown();
      else pauseGame('manual');
    }
  } else if (k === 'KeyM') {
    toggleMute();
  } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && state.status !== 'running' && (!el.menu.hidden || !el.over.hidden)) {
    const ids = Object.keys(CHARACTERS);
    const i = ids.indexOf(selectedChar) + (k === 'ArrowRight' ? 1 : -1);
    selectChar(ids[(i + ids.length) % ids.length]);
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') setSlide(state, false);
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  doJump();
});
const hold = (btn, down, up) => {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); down(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, up);
};
hold($('btn-jump'), doJump, () => {});
hold($('btn-slide'), () => { if (!paused) setSlide(state, true); }, () => setSlide(state, false));

$('play').addEventListener('click', begin);
$('again').addEventListener('click', begin);
$('resume').addEventListener('click', () => { audio.unlock(); startCountdown(); });
$('restart').addEventListener('click', begin);

function toggleMute() {
  audio.setMuted(!audio.isMuted());
  el.mute.classList.toggle('off', audio.isMuted());
}
for (const a of document.querySelectorAll('a.bmc')) a.addEventListener('click', () => setTimeout(() => a.blur(), 0));
el.mute.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); el.mute.blur(); });
$('pause-btn').addEventListener('click', (e) => { e.stopPropagation(); pauseGame('manual'); e.currentTarget.blur(); });

// ---------- loop ----------
const MENU_FRAME_MS = 1000 / 30; // the menu needs far fewer frames than a run
let lastPaint = 0;
let lastPreview = 0;
let lastHud = 0;
let stillKey = null; // set while the picture is frozen (paused), so it is not redrawn
const shown = new Map(); // HUD values already on screen: touching the page costs time, so only write changes
function put(key, value, apply) {
  if (shown.get(key) === value) return;
  shown.set(key, value);
  apply(value);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (countdown > 0) {
    countdown -= dt;
    if (countdown <= 0) finishCountdown();
    else el.countdown.textContent = String(Math.ceil(countdown));
  }

  const playing = state.status === 'running' && !paused;
  if (!paused) clock += dt;

  if (playing) {
    // The simulation always advances in fixed ticks (see TICK) so every run can be replayed exactly.
    acc += dt;
    for (let n = 0; acc >= TICK && n < 12 && state.status === 'running'; n++) {
      step(state, TICK);
      acc -= TICK;
      for (const ev of state.events) {
        audio.play(ev, CHARACTERS[state.character].chaser, { type: state.lastPickup?.type, combo: state.combo });
        if (ev === 'pickup') effects.pickup(state.lastPickup, state.combo);
        if (ev === 'perfect') effects.perfect(PERFECT_BONUS);
        if (ev === 'land') effects.land();
        if (ev === 'hit') shake = 14;
        if (ev === 'caught') shake = 24;
      }
    }
    if (state.status === 'running') {
      phaseTarget = advance(phaseTarget, dt);
      sinceSave += dt;
      if (sinceSave > 2) { sinceSave = 0; saveGame(); }
    } else {
      finish();
    }
  } else {
    acc = 0;
  }
  phase = chase(phase, phaseTarget, dt);
  shake = Math.max(0, shake - dt * 60);
  const menuUp = !el.menu.hidden || !el.over.hidden;
  const still = paused && shake === 0 ? `${state.seed}:${state.tick}:${phase}` : null;
  if ((still === null || still !== stillKey) && (!menuUp || now - lastPaint >= MENU_FRAME_MS)) {
    // a frozen picture is drawn only once, so it has to be complete
    draw(ctx, state, clock, { shake, phase, effects, dt: paused ? 0 : dt, lead: paused ? 0 : acc, settle: paused });
    lastPaint = now;
    stillKey = still;
  }
  if (menuUp && now - lastPreview >= MENU_FRAME_MS) {
    for (const pv of previews) drawPreview(pv.ctx, pv.w, pv.h, pv.id, now / 1000);
    lastPreview = now;
  }

  // reading speed, not frame rate: ten updates a second is plenty
  if (state.status === 'running' && now - lastHud >= 100) {
    lastHud = now;
    const pct = Math.max(0, Math.min(1, (state.gap - CATCH_GAP) / (MAX_GAP - CATCH_GAP)));
    put('score', displayScore(state), (v) => { el.score.textContent = v; });
    // sliding the bar (rather than resizing it) moves it without a new page layout
    put('fill', `translateX(${((pct - 1) * 100).toFixed(0)}%)`, (v) => { el.fill.style.transform = v; });
    put('level', pct < 0.3 ? 'danger' : pct < 0.55 ? 'warn' : '', (v) => { el.meter.className = v; });
    put('metres', `${Math.max(0, Math.round((state.gap - CATCH_GAP) / 20))} m`, (v) => { el.meterM.textContent = v; });
  }
  requestAnimationFrame(frame);
}

// ---------- boot: pick up a saved run after a reload ----------
const saved = loadSave();
if (saved) {
  state = saved.state;
  runToken = saved.token;
  setSlide(state, false); // the keys are not held after a reload (recorded, so the run still replays exactly)
  selectChar(state.character, false);
  phaseTarget = phase = saved.phaseTarget;
  games = 1;
  el.menu.hidden = true;
  el.hud.hidden = false;
  el.touch.hidden = false;
  el.score.textContent = displayScore(state);
  paused = true;
  pauseReason = 'restored';
  showPause('Welcome back!', 'We saved your run. Score');
}
requestAnimationFrame(frame);

// ---------- leaderboard ----------
const SELECTED = { bc: 'any', bp: 'all' };
let boardSeq = 0;

function setTabs(group, attr, value) {
  for (const b of $(group).querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset[attr] === value));
}
function row(cls, ...cells) {
  const li = document.createElement('li');
  li.className = cls;
  for (const [c, text] of cells) { const sp = document.createElement('span'); sp.className = c; sp.textContent = text; li.append(sp); }
  return li;
}
async function loadBoard() {
  const seq = ++boardSeq;
  const list = $('board-list');
  list.replaceChildren(row('msg', ['nm', 'Loading…']));
  $('board-me').textContent = '';
  const data = await fetchBoard(SELECTED.bc, SELECTED.bp);
  if (seq !== boardSeq) return; // a newer request replaced this one
  if (!data.enabled) {
    list.replaceChildren(row('msg', ['nm', data.error ? 'Could not load the leaderboard. Try again later.' : 'The leaderboard is not available here yet.']));
    return;
  }
  if (!data.entries.length) list.replaceChildren(row('msg', ['nm', 'No scores yet. Be the first!']));
  else list.replaceChildren(...data.entries.map((e) => row(e.you ? 'you' : '', ['rk', `#${e.rank}`], ['nm', e.name], ['sc', String(e.score)])));
  $('board-me').textContent = data.me ? `Your best here: #${data.me.rank} with ${data.me.score}` : '';
}
function openBoard(character = 'any') {
  SELECTED.bc = character;
  setTabs('board-chars', 'bc', SELECTED.bc);
  setTabs('board-periods', 'bp', SELECTED.bp);
  el.board.hidden = false;
  analytics.track('leaderboard_view', { character, period: SELECTED.bp });
  loadBoard();
}
function closeBoard() { el.board.hidden = true; boardSeq++; }
$('open-board').addEventListener('click', () => openBoard('any'));
$('open-board-over').addEventListener('click', () => openBoard(lastRun?.character ?? 'any'));
$('board-close').addEventListener('click', closeBoard);
$('board-chars').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { SELECTED.bc = b.dataset.bc; setTabs('board-chars', 'bc', SELECTED.bc); loadBoard(); } });
$('board-periods').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { SELECTED.bp = b.dataset.bp; setTabs('board-periods', 'bp', SELECTED.bp); loadBoard(); } });

// ---------- submitting a score ----------
const setStatus = (text, kind = '') => { const n = $('submit-status'); n.textContent = text; n.className = `status ${kind}`; };

function prepareSubmitForm() {
  const form = $('submit-form');
  const canRank = boardOn && lastRun?.token;
  form.hidden = !canRank;
  $('name-input').value = savedName();
  $('submit-score').disabled = false;
  if (canRank) setStatus('');
  else setStatus(boardOn ? 'Ranked score unavailable for this run (offline when it started).' : '', '');
}

$('submit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!lastRun?.token) return;
  const name = $('name-input').value.trim();
  if (name.length < 2) { setStatus('Please enter a name (2-16 characters).', 'err'); return; }
  $('submit-score').disabled = true;
  setStatus('Checking your run…');
  const res = await submitRun({ ...lastRun, name });
  analytics.track('score_submit', { character: lastRun.character, score: lastRun.score, ok: res.ok });
  if (res.ok) {
    saveName(name);
    const r = res.ranks;
    setStatus(`Ranked! #${r.day} today · #${r.week} this week · #${r.all} all-time`, 'ok');
    $('submit-form').hidden = true;
    lastRun = { ...lastRun, token: null };
  } else {
    setStatus(res.error, 'err');
    $('submit-score').disabled = res.error?.includes('already') || false;
  }
});

// ---------- analytics consent ----------
function syncConsentUi() {
  el.consent.hidden = !analytics.needsAnswer();
  $('cookie-settings').hidden = !analytics.enabled;
}
$('consent-yes').addEventListener('click', () => { analytics.grant(); syncConsentUi(); analytics.track('consent_granted'); });
$('consent-no').addEventListener('click', () => { analytics.deny(); syncConsentUi(); });
$('cookie-settings').addEventListener('click', () => { el.consent.hidden = false; });
syncConsentUi();

$('open-board').hidden = true; // shown once we know the server is there
$('open-board-over').hidden = true;
leaderboardEnabled().then((on) => { boardOn = on; $('open-board').hidden = !on; $('open-board-over').hidden = !on; });

// Hooks used by the end-to-end tests.
window.__tigerGame = {
  get state() { return state; },
  get paused() { return paused; },
  get countdown() { return countdown; },
  get phase() { return phase; },
  get selectedChar() { return selectedChar; },
  get lastRun() { return lastRun; },
  get runToken() { return runToken; },
  get phaseTarget() { return phaseTarget; },
  setPhase(p) { phaseTarget = phase = p; },
};
