// Day / night cycle. Pure maths (no DOM) so it can be unit tested.
//
// `phase` is a number in [0, 1):
//   0.00 midday · 0.25 dusk · 0.50 midnight · 0.75 dawn · back to midday

export const DAY_LENGTH = 80; // seconds of play for one full day->night->day cycle
export const STAGES = ['Day', 'Dusk', 'Night', 'Dawn'];

export const wrap = (p) => ((p % 1) + 1) % 1;
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function smooth(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Phase after `dt` more seconds of play. */
export function advance(p, dt) {
  return wrap(p + dt / DAY_LENGTH);
}

/** Start of the next stage (Day -> Dusk -> Night -> Dawn -> Day). Used for each replay. */
export function nextStage(p) {
  return wrap(Math.floor(wrap(p) * 4 + 1e-9) / 4 + 0.25);
}

export function stageName(p) {
  return STAGES[Math.floor(wrap(p) * 4 + 1e-9) % 4];
}

/** Ease the displayed phase towards the target so transitions are gradual, never a jump. */
export function chase(current, target, dt, rate = 2) {
  let d = wrap(target - current);
  if (d > 0.75) d -= 1; // tiny overshoot: don't run all the way round
  if (Math.abs(d) < 1e-5) return wrap(target);
  return wrap(current + d * Math.min(1, dt * rate));
}

/** Height of the sun: +1 midday, 0 at the horizon (dusk/dawn), -1 midnight. */
export const sunHeight = (p) => Math.cos(p * 2 * Math.PI);

/** 0 in daylight, 1 in full night. */
export const darkness = (p) => smooth(0.3, -0.4, sunHeight(p));

/** 1 at the horizon moments (sunset/sunrise), 0 otherwise. */
export const glow = (p) => clamp01(1 - Math.abs(sunHeight(p)) / 0.45);

const KEYS = [
  { p: 0.0, top: [58, 150, 224], mid: [132, 204, 246], bot: [232, 246, 255] },
  { p: 0.25, top: [92, 58, 142], mid: [228, 90, 120], bot: [255, 176, 70] },
  { p: 0.5, top: [6, 10, 34], mid: [18, 32, 78], bot: [40, 60, 114] },
  { p: 0.75, top: [246, 162, 60], mid: [255, 207, 112], bot: [255, 240, 194] },
  { p: 1.0, top: [58, 150, 224], mid: [132, 204, 246], bot: [232, 246, 255] },
];

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const css = (rgb) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;

/** Sky gradient colours (css strings) for a phase. */
export function skyColors(p) {
  const q = wrap(p);
  let i = 0;
  while (i < KEYS.length - 2 && q >= KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = smooth(0, 1, (q - a.p) / (b.p - a.p));
  return { top: css(mix(a.top, b.top, t)), mid: css(mix(a.mid, b.mid, t)), bot: css(mix(a.bot, b.bot, t)) };
}
