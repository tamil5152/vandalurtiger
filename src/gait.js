// How fast the legs and arms cycle. Kept apart from the drawing so it can be tuned and tested.
import { START_SPEED, MAX_SPEED } from './logic.js';

/** Full strides per second at the starting speed. */
export const CADENCE = { man: 2.6, lady: 2.6, tigerRunner: 3, tiger: 2.6, cheetah: 3.1, elephant: 1.8 };
const FASTER_AT_TOP_SPEED = 0.25; // legs turn over 25% quicker once the game is at full speed

export function cadence(who, speed = START_SPEED) {
  const k = Math.max(0, Math.min(1, (speed - START_SPEED) / (MAX_SPEED - START_SPEED)));
  return CADENCE[who] * (1 + FASTER_AT_TOP_SPEED * k);
}

const clocks = new WeakMap(); // run -> { who: { t, u } }

/**
 * Stride phase (0..1) for one animal in this run. The phase is accumulated frame by frame, so a change of
 * speed never makes the legs jump, and it stands still while the animation clock `t` is paused.
 */
export function stride(state, who, t) {
  const key = state.gaitKey ?? state; // the renderer may pass a moved-on copy of the run
  let run = clocks.get(key);
  if (!run) clocks.set(key, (run = {}));
  const hz = cadence(who, state.speed);
  const c = run[who];
  if (!c) run[who] = { t, u: (t * hz) % 1 };
  else {
    c.u = (c.u + Math.max(0, t - c.t) * hz) % 1;
    c.t = t;
  }
  return run[who].u;
}
