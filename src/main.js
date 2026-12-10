import {
  createState, start, step, jump, setSlide, displayScore, loadBest, saveBest,
  MAX_GAP, CATCH_GAP,
} from './logic.js';
import { draw } from './render.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const el = {
  hud: $('hud'), menu: $('menu'), over: $('over'), touch: $('touch'),
  score: $('score'), best: $('best'), meter: $('meter'), fill: $('meter-fill'),
  finalScore: $('final-score'), finalBest: $('final-best'), mute: $('mute'),
};

const audio = createAudio();
let state = createState();
let best = loadBest(localStorage);
let shake = 0;
let paused = false;
let last = performance.now();
let clock = 0;

el.best.textContent = best;

function begin() {
  audio.unlock();
  state = createState();
  start(state);
  best = loadBest(localStorage);
  el.best.textContent = best;
  el.menu.hidden = true;
  el.over.hidden = true;
  el.hud.hidden = false;
  el.touch.hidden = false;
  audio.play('start');
}

function finish() {
  best = saveBest(localStorage, displayScore(state));
  el.finalScore.textContent = displayScore(state);
  el.finalBest.textContent = best;
  el.best.textContent = best;
  el.over.hidden = false;
  el.touch.hidden = true;
}

function doJump() {
  if (state.status === 'running') jump(state);
}

// ---- input ----
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') {
    if (state.status === 'ready') begin();
    else if (state.status === 'over') begin();
    else doJump();
  } else if (k === 'ArrowDown' || k === 'KeyS') {
    keys.add('slide');
    setSlide(state, true);
  } else if (k === 'Enter' && state.status !== 'running') {
    begin();
  } else if (k === 'KeyP' || k === 'Escape') {
    paused = !paused && state.status === 'running';
  } else if (k === 'KeyM') {
    toggleMute();
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    keys.delete('slide');
    setSlide(state, false);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  if (state.status === 'running') doJump();
});
const hold = (btn, down, up) => {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); down(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, up);
};
hold($('btn-jump'), doJump, () => {});
hold($('btn-slide'), () => setSlide(state, true), () => setSlide(state, false));

$('play').addEventListener('click', begin);
$('again').addEventListener('click', begin);

function toggleMute() {
  audio.setMuted(!audio.isMuted());
  el.mute.textContent = audio.isMuted() ? '🔇' : '🔊';
}
el.mute.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); el.mute.blur(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.status === 'running') paused = true; });

// ---- loop ----
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  clock += dt;
  if (!paused) {
    const wasRunning = state.status === 'running';
    step(state, dt);
    for (const ev of state.events) {
      audio.play(ev);
      if (ev === 'hit') shake = 14;
      if (ev === 'caught') shake = 24;
    }
    if (wasRunning && state.status === 'over') finish();
  }
  shake = Math.max(0, shake - dt * 60);
  draw(ctx, state, clock, { shake });

  if (state.status === 'running') {
    el.score.textContent = displayScore(state);
    const pct = Math.max(0, Math.min(1, (state.gap - CATCH_GAP) / (MAX_GAP - CATCH_GAP)));
    el.fill.style.width = `${(pct * 100).toFixed(0)}%`;
    el.meter.classList.toggle('danger', pct < 0.3);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small read-only-ish hook used by the end-to-end tests.
window.__tigerGame = {
  get state() { return state; },
  get paused() { return paused; },
};
