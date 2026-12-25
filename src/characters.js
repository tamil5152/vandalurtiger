// The characters on screen: which drawing to use for each runner and chaser, and how far apart they are drawn.
// The artwork itself lives in src/art/ (all drawn with vectors, no image files); each pose is cached.
import { GROUND_Y, PLAYER_X, CATCH_GAP, CHARACTERS } from './logic.js';
import { drawHuman } from './art/human.js';
import { drawCat } from './art/cat.js';
import { drawElephant } from './art/elephant.js';
import { drawPose } from './art/cache.js';
import { TAU } from './art/shapes.js';
import { stride } from './gait.js';

const FRAMES = 24; // poses per stride: more than the screen can show at these cadences
const RUNNER_TIGER_SCALE = 0.66;
const BOX = { // [left, top, width, height] around each character's origin (x, ground)
  human: [-110, -165, 200, 180],
  cat: [-265, -165, 345, 182],
  runnerTiger: [-180, -125, 240, 140],
  elephant: [-290, -270, 470, 290],
};

/** Map the logical chaser gap to how far (px) its head is drawn from the runner. */
export function tigerVisualGap(gap) {
  return 40 + (gap - CATCH_GAP) * 0.5;
}

/** Dust kicked up by the feet (stateless: puffs drift back as the ground scrolls). */
function dust(c, x, ground, dist, strength = 1, scale = 1) {
  for (let i = 0; i < 7; i++) {
    const u = ((dist * 0.85 + i * 36) % 252) / 252; // age 0..1
    c.fillStyle = `rgba(196,156,104,${(1 - u) * 0.3 * strength})`;
    c.beginPath();
    c.arc(x - u * 190 * scale, ground - 3 - u * 24 * scale, (3.5 + u * 15) * scale, 0, TAU);
    c.fill();
  }
}

const chaserOpen = (state) => Math.max(0, Math.min(1, (260 - state.gap) / 190));
const snap = (value, steps) => Math.round(value * steps) / steps;
const pose = (u) => Math.floor(u * FRAMES) % FRAMES;
// in the air the pose follows the vertical speed; outside this range it no longer changes
const snapVy = (vy) => Math.max(-600, Math.min(600, Math.round(vy / 100) * 100));

/** The animal chasing the player (tiger, cheetah or elephant), drawn behind the runner. */
export function drawChaser(c, state, t, kind) {
  const x = PLAYER_X - tigerVisualGap(state.gap);
  const open = chaserOpen(state);
  const frame = pose(stride(state, kind, t));
  const u = frame / FRAMES;
  if (kind === 'elephant') {
    dust(c, x - 165, GROUND_Y, state.distance, 1.5, 1.6);
    const trunk = snap(open, 4);
    drawPose(c, `elephant:${frame}:${trunk}`, BOX.elephant, x, GROUND_Y, (g) => drawElephant(g, { x: 0, ground: 0, u, open: trunk }));
  } else {
    dust(c, x - 120, GROUND_Y, state.distance, 1, 1);
    const jaw = snap(0.15 + open * 0.85, 3);
    drawPose(c, `${kind}:${frame}:${jaw}`, BOX.cat, x, GROUND_Y, (g) => drawCat(g, { x: 0, ground: 0, species: kind, u, open: jaw }));
  }
}

function drawRunnerTiger(c, state, t) {
  const p = state.player;
  const air = !p.onGround;
  const crouch = p.sliding && !air ? 36 : 0;
  const open = state.gap < 170 ? 0.55 : 0.2; // panting; wider when the elephant is close
  const vy = air ? snapVy(p.vy ?? 0) : 0;
  const frame = air || crouch ? 0 : pose(stride(state, 'tigerRunner', t));
  if (!air) dust(c, PLAYER_X - 30, GROUND_Y, state.distance, 0.8, 0.6);
  c.translate(PLAYER_X + 45, GROUND_Y - p.y);
  if (state.stumble > 0) c.rotate(Math.sin(t * 40) * 0.06);
  drawPose(c, `runner-tiger:${air ? `air${vy}` : crouch ? 'slide' : frame}:${open}`, BOX.runnerTiger, 0, 0, (g) => drawCat(g, {
    x: 0, ground: 0, scale: RUNNER_TIGER_SCALE, species: 'tiger', u: frame / FRAMES, open, crouch, air, vy, shadow: false,
  }));
}

function drawRunnerHuman(c, state, t, kind) {
  const p = state.player;
  const air = !p.onGround;
  const sliding = !air && p.sliding;
  const scared = state.gap < 170;
  const vy = air ? snapVy(p.vy ?? 0) : 0;
  const frame = air || sliding ? 0 : pose(stride(state, kind, t));
  if (!air && !sliding) dust(c, PLAYER_X - 14, GROUND_Y, state.distance, 0.7, 0.5);
  c.translate(PLAYER_X, GROUND_Y - p.y);
  if (state.stumble > 0) c.rotate(Math.sin(t * 38) * 0.12);
  const what = air ? `air${vy}` : sliding ? 'slide' : frame;
  drawPose(c, `${kind}:${what}:${scared}`, BOX.human, 0, 0, (g) => drawHuman(g, {
    x: 0, ground: 0, kind, u: frame / FRAMES, air, vy, sliding, scared,
  }));
}

/** The character the player controls. */
export function drawRunner(c, state, t, kind) {
  c.save();
  if (state.invuln > 0 && Math.floor(t * 14) % 2 === 0) c.globalAlpha = 0.45; // blink after a hit
  if (kind === 'tiger') drawRunnerTiger(c, state, t);
  else drawRunnerHuman(c, state, t, kind);
  c.restore();
}

/** Little animated scene used on the character-select cards. */
export function drawPreview(c, w, h, characterId, t) {
  const ch = CHARACTERS[characterId] ?? CHARACTERS.man;
  const s = 0.44;
  const state = {
    distance: t * 300, gap: 210, invuln: 0, stumble: 0, character: characterId,
    player: { y: 0, vy: 0, onGround: true, sliding: false },
  };
  c.clearRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#9fd6f5'); g.addColorStop(1, '#fff1c9');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#7bb342'; c.fillRect(0, h - 26, w, 8);
  c.fillStyle = '#c1844a'; c.fillRect(0, h - 18, w, 18);
  c.save();
  c.translate(w * 0.62 - PLAYER_X * s, h - 14 - GROUND_Y * s);
  c.scale(s, s);
  drawChaser(c, state, t, ch.chaser);
  drawRunner(c, state, t, ch.runner);
  c.restore();
}
