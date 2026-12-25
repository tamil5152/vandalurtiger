// The characters on screen: which drawing to use for each runner and chaser, and how far apart they are drawn.
// The artwork itself lives in src/art/ (all drawn with vectors, no image files).
import { GROUND_Y, PLAYER_X, CATCH_GAP, CHARACTERS } from './logic.js';
import { drawHuman, HUMAN_STRIDE } from './art/human.js';
import { drawCat, CAT_STRIDE } from './art/cat.js';
import { drawElephant, ELEPHANT_STRIDE } from './art/elephant.js';
import { wrap, TAU } from './art/shapes.js';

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

/** The animal chasing the player (tiger, cheetah or elephant), drawn behind the runner. */
export function drawChaser(c, state, t, kind) {
  const x = PLAYER_X - tigerVisualGap(state.gap);
  const open = chaserOpen(state);
  if (kind === 'elephant') {
    dust(c, x - 165, GROUND_Y, state.distance, 1.5, 1.6);
    drawElephant(c, { x, ground: GROUND_Y, u: wrap(state.distance / ELEPHANT_STRIDE), t, open });
  } else {
    dust(c, x - 120, GROUND_Y, state.distance, 1, 1);
    drawCat(c, { x, ground: GROUND_Y, species: kind, u: wrap(state.distance / CAT_STRIDE[kind]), t, open: 0.15 + open * 0.85 });
  }
}

/** The character the player controls. */
export function drawRunner(c, state, t, kind) {
  const p = state.player;
  const blink = state.invuln > 0 && Math.floor(t * 14) % 2 === 0;
  c.save();
  if (blink) c.globalAlpha = 0.45;
  if (kind === 'tiger') {
    const scale = 0.66;
    const air = !p.onGround;
    if (!air) dust(c, PLAYER_X - 30, GROUND_Y, state.distance, 0.8, 0.6);
    drawCat(c, {
      x: PLAYER_X + 45, ground: GROUND_Y - p.y, scale, species: 'tiger',
      u: wrap(state.distance / (CAT_STRIDE.tiger * scale)), t,
      open: state.gap < 170 ? 0.55 : 0.2, // panting; wider when the elephant is close
      crouch: p.sliding && !air ? 36 : 0, air, vy: p.vy ?? 0, shadow: false,
      tilt: state.stumble > 0 ? Math.sin(t * 40) * 0.06 : 0,
    });
  } else {
    if (p.onGround && !p.sliding) dust(c, PLAYER_X - 14, GROUND_Y, state.distance, 0.7, 0.5);
    drawHuman(c, {
      x: PLAYER_X, ground: GROUND_Y - p.y, kind, u: wrap(state.distance / HUMAN_STRIDE), t,
      air: !p.onGround, vy: p.vy ?? 0, sliding: p.sliding, stumble: state.stumble, scared: state.gap < 170,
    });
  }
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
