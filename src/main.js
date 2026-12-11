import {
  createState, start, step, jump, setSlide, displayScore, loadBest, saveBest,
  serialize, restore, MAX_GAP, CATCH_GAP, CHARACTERS, DEFAULT_CHARACTER, isCharacter,
} from './logic.js';
import { drawPreview } from './characters.js';
import { advance, chase, nextStage } from './daynight.js';
import { draw } from './render.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const el = {
  hud: $('hud'), menu: $('menu'), over: $('over'), touch: $('touch'), pause: $('pause'), countdown: $('countdown'),
  score: $('score'), best: $('best'), meter: $('meter'), fill: $('meter-fill'),
  finalScore: $('final-score'), finalBest: $('final-best'), mute: $('mute'),
  pauseTitle: $('pause-title'), pauseMsg: $('pause-msg'), pauseScore: $('pause-score'),
};

const SAVE_KEY = 'puli.save';
const CHAR_KEY = 'puli.char';
const RESUME_COUNTDOWN = 3; // seconds shown before play continues

const audio = createAudio();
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
};
function selectChar(id, persist = true) {
  if (!isCharacter(id)) return;
  selectedChar = id;
  for (const b of cards) b.setAttribute('aria-checked', String(b.dataset.char === id));
  const chaser = CHARACTERS[id].chaserName;
  $('menu-sub').textContent = SUBS[id];
  $('chaser-label').textContent = `${chaser[0].toUpperCase()}${chaser.slice(1)} distance`;
  if (persist) { try { localStorage.setItem(CHAR_KEY, id); } catch { /* ignore */ } }
}
for (const b of cards) b.addEventListener('click', () => selectChar(b.dataset.char));
selectChar(selectedChar, false);

// ---------- save / restore (survives tab discards and reloads) ----------
function saveGame() {
  try {
    if (state.status !== 'running') return;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ run: serialize(state), phaseTarget }));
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
    return { state: s, phaseTarget: Number.isFinite(raw.phaseTarget) ? raw.phaseTarget : 0 };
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
}

function startCountdown() {
  if (!paused || countdown > 0 || state.status !== 'running') return;
  countdown = RESUME_COUNTDOWN;
  el.pause.hidden = true;
  el.countdown.hidden = false;
  el.countdown.textContent = String(RESUME_COUNTDOWN);
  audio.resume();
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
  hidePauseUi();
  clearSave();
  state = createState(undefined, selectedChar);
  start(state);
  // every replay moves the sky on to the next stage: day -> dusk -> night -> dawn -> day
  if (games > 0) phaseTarget = nextStage(phaseTarget);
  games++;
  best = loadBest(localStorage);
  el.best.textContent = best;
  el.menu.hidden = true;
  el.over.hidden = true;
  el.hud.hidden = false;
  el.touch.hidden = false;
  audio.play('start');
}

function finish() {
  clearSave();
  $('over-title').textContent = `The ${CHARACTERS[state.character].chaserName} caught you!`;
  best = saveBest(localStorage, displayScore(state));
  el.finalScore.textContent = displayScore(state);
  el.finalBest.textContent = best;
  el.best.textContent = best;
  el.over.hidden = false;
  el.touch.hidden = true;
}

function doJump() {
  if (state.status === 'running' && !paused) jump(state);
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
  } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && state.status !== 'running' && !el.menu.hidden) {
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
  el.mute.textContent = audio.isMuted() ? '🔇' : '🔊';
}
el.mute.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); el.mute.blur(); });

// ---------- loop ----------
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
    step(state, dt);
    for (const ev of state.events) {
      audio.play(ev, CHARACTERS[state.character].chaser);
      if (ev === 'hit') shake = 14;
      if (ev === 'caught') shake = 24;
    }
    if (state.status === 'running') {
      phaseTarget = advance(phaseTarget, dt);
      sinceSave += dt;
      if (sinceSave > 2) { sinceSave = 0; saveGame(); }
    } else {
      finish();
    }
  }
  phase = chase(phase, phaseTarget, dt);
  shake = Math.max(0, shake - dt * 60);
  draw(ctx, state, clock, { shake, phase });
  if (!el.menu.hidden) for (const pv of previews) drawPreview(pv.ctx, pv.w, pv.h, pv.id, performance.now() / 1000);

  if (state.status === 'running') {
    el.score.textContent = displayScore(state);
    const pct = Math.max(0, Math.min(1, (state.gap - CATCH_GAP) / (MAX_GAP - CATCH_GAP)));
    el.fill.style.width = `${(pct * 100).toFixed(0)}%`;
    el.meter.classList.toggle('danger', pct < 0.3);
  }
  requestAnimationFrame(frame);
}

// ---------- boot: pick up a saved run after a reload ----------
const saved = loadSave();
if (saved) {
  state = saved.state;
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

// Hooks used by the end-to-end tests.
window.__tigerGame = {
  get state() { return state; },
  get paused() { return paused; },
  get countdown() { return countdown; },
  get phase() { return phase; },
  get selectedChar() { return selectedChar; },
  get phaseTarget() { return phaseTarget; },
  setPhase(p) { phaseTarget = phase = p; },
};
