// Pure game logic for "Puli Thurathuthu" (the tiger is chasing!).
// No DOM access here so everything can be unit tested in Node.

export const W = 960;
export const H = 540;
export const GROUND_Y = 440; // y of the road surface (feet of runner)
export const PLAYER_X = 330;
export const PLAYER_W = 38;
export const STAND_H = 92;
export const SLIDE_H = 44;

/** The simulation always advances in fixed ticks so a run can be replayed exactly (leaderboard check). */
export const TICK = 1 / 120;
export const MAX_RUN_TICKS = 120 * 60 * 30; // a ranked run can last at most 30 minutes

export const GRAVITY = 2400;
export const JUMP_V = 1000;

export const START_SPEED = 380;
export const MAX_SPEED = 720;
export const START_GAP = 280; // distance between tiger and man
export const MAX_GAP = 400;
export const CATCH_GAP = 50; // tiger grabs the man at this distance
export const HIT_PENALTY = 120;
export const PICKUP_BONUS = 28; // chaser pushed back per pickup
export const PERFECT_BONUS = 100; // extra score for catching a whole jump arc
export const PICKUP_REACH = 16; // pickups are forgiving: the catch box is this much bigger on every side
export const INVULN_TIME = 1.3;
/** Height above the feet of the runner's middle: pickup arcs are laid along the path this point travels. */
export const BODY_MID = 46;
/** A jump pressed this close to the ground while falling is remembered and fires on landing. */
export const BUFFER_HEIGHT = 80;

/**
 * Playable characters. `hit` is the collision box while running / sliding (px).
 * The runner is chased by `chaser`.
 */
export const CHARACTERS = {
  man: {
    id: 'man', name: 'Man', runner: 'man', chaser: 'tiger', chaserName: 'tiger',
    blurb: 'Runs from the tiger', hit: { w: PLAYER_W, h: STAND_H, slideW: PLAYER_W + 22, slideH: SLIDE_H },
  },
  lady: {
    id: 'lady', name: 'Lady', runner: 'lady', chaser: 'tiger', chaserName: 'tiger',
    blurb: 'Runs from the tiger', hit: { w: PLAYER_W - 2, h: STAND_H - 4, slideW: PLAYER_W + 18, slideH: SLIDE_H },
  },
  tiger: {
    id: 'tiger', name: 'Tiger', runner: 'tiger', chaser: 'elephant', chaserName: 'elephant',
    blurb: 'Runs from the elephant', hit: { w: 84, h: 80, slideW: 96, slideH: 44 },
  },
  cheetah: {
    id: 'cheetah', name: 'Cheetah chase', runner: 'man', chaser: 'cheetah', chaserName: 'cheetah',
    blurb: 'Man runs from the cheetah', hit: { w: PLAYER_W, h: STAND_H, slideW: PLAYER_W + 22, slideH: SLIDE_H },
  },
};
export const DEFAULT_CHARACTER = 'man';
export const isCharacter = (id) => Object.prototype.hasOwnProperty.call(CHARACTERS, id);

export const OBSTACLE_TYPES = {
  rock: { w: 54, h: 44, y: 0, action: 'jump' },
  pot: { w: 44, h: 62, y: 0, action: 'jump' },
  cart: { w: 130, h: 74, y: 0, action: 'jump' },
  cow: { w: 96, h: 66, y: 0, action: 'jump' },
  // Hanging palm frond / kite string: must slide under it.
  frond: { w: 90, h: 46, y: 62, action: 'slide' },
};
export const PICKUP_TYPES = {
  coconut: { w: 34, h: 34, points: 30 },
  banana: { w: 38, h: 30, points: 30 },
  jasmine: { w: 30, h: 30, points: 60 },
};

/** Small deterministic PRNG so tests (and replays) are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // expose the internal state so a run can be saved and resumed exactly
  rng.getState = () => a;
  rng.setState = (v) => {
    a = v >>> 0;
  };
  return rng;
}

export function createState(seed = Date.now(), character = DEFAULT_CHARACTER) {
  return {
    seed,
    character: isCharacter(character) ? character : DEFAULT_CHARACTER,
    rng: mulberry32(seed),
    status: 'ready', // ready | running | over
    tick: 0, // number of fixed ticks simulated so far
    inputs: [], // [tick, code] for every player input: 1 jump, 2 slide down, 3 slide up
    time: 0,
    distance: 0,
    score: 0,
    pickups: 0,
    hits: 0,
    speed: START_SPEED,
    gap: START_GAP,
    invuln: 0,
    stumble: 0,
    overReason: null,
    nextSpawn: 700, // distance (px) until the next spawn
    player: { y: 0, vy: 0, onGround: true, sliding: false, wantSlide: false, buffered: false },
    entities: [], // obstacles + pickups
    events: [], // one-shot events for sound/FX: 'jump','land','hit','pickup','perfect','caught','roar'
    groupSeq: 0, // id of the last pickup arc
    groupTaken: {}, // arc id -> pickups caught so far
    lastPickup: null, // { type, points, y } of the newest catch
    combo: 0, // catches in quick succession
    comboAt: -1, // state.time of the newest catch
    roarCooldown: 0,
  };
}

export const INPUT_JUMP = 1;
export const INPUT_SLIDE_ON = 2;
export const INPUT_SLIDE_OFF = 3;

export function start(state) {
  if (state.status === 'ready') state.status = 'running';
}

export function jump(state) {
  if (state.status !== 'running') return false;
  const p = state.player;
  if (!p.onGround) {
    // pressed just before touching down: remember it, so a slightly early press is not wasted
    if (!p.buffered && p.vy < 0 && p.y < BUFFER_HEIGHT) {
      p.buffered = true;
      state.inputs.push([state.tick, INPUT_JUMP]);
    }
    return false;
  }
  takeOff(state);
  state.inputs.push([state.tick, INPUT_JUMP]);
  return true;
}

function takeOff(state) {
  const p = state.player;
  p.vy = JUMP_V;
  p.onGround = false;
  p.sliding = false;
  p.buffered = false;
  state.events.push('jump');
}

export function setSlide(state, on) {
  const p = state.player;
  p.wantSlide = !!on;
  if (state.status !== 'running') return;
  state.inputs.push([state.tick, on ? INPUT_SLIDE_ON : INPUT_SLIDE_OFF]);
  if (on && p.onGround) p.sliding = true;
  if (!on) p.sliding = false;
  // Pressing slide in mid air makes you drop faster
  if (on && !p.onGround) { p.vy = Math.min(p.vy, -500); p.buffered = false; }
}

export function playerBox(state) {
  const p = state.player;
  const hit = (CHARACTERS[state.character] ?? CHARACTERS[DEFAULT_CHARACTER]).hit;
  const h = p.sliding ? hit.slideH : hit.h;
  const w = p.sliding ? hit.slideW : hit.w;
  // forgiving hitbox: shrink slightly
  const pad = 6;
  return {
    x: PLAYER_X - w / 2 + pad,
    y: GROUND_Y - p.y - h + pad, // top
    w: w - pad * 2,
    h: h - pad * 1.5,
  };
}

export function entityBox(e) {
  const pad = e.kind === 'pickup' ? 0 : 5;
  return {
    x: e.x + pad,
    y: GROUND_Y - e.y - e.h + pad,
    w: e.w - pad * 2,
    h: e.h - pad * 2,
  };
}

export function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

const grow = (b, m) => ({ x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 });

function collect(state, e) {
  e.taken = true;
  state.pickups++;
  state.score += e.points;
  state.gap = Math.min(MAX_GAP, state.gap + PICKUP_BONUS);
  state.combo = state.time - state.comboAt < 0.7 ? state.combo + 1 : 1;
  state.comboAt = state.time;
  state.lastPickup = { type: e.type, points: e.points, y: e.y + e.h / 2 };
  state.events.push('pickup');
  if (!e.group) return;
  state.groupTaken[e.group] = (state.groupTaken[e.group] ?? 0) + 1;
  if (state.groupTaken[e.group] === ARC_OFFSETS.length) {
    state.score += PERFECT_BONUS;
    state.events.push('perfect');
  }
}

/** Spawn an obstacle (and sometimes pickups) at the right edge. */
export function spawn(state) {
  const r = state.rng;
  const names = Object.keys(OBSTACLE_TYPES);
  // frond becomes more common as the game speeds up
  let type;
  const roll = r();
  if (roll < 0.22) type = 'frond';
  else type = names[Math.floor(r() * (names.length - 1))];
  const def = OBSTACLE_TYPES[type];
  const x = W + 260; // far enough right that a whole pickup arc starts off-screen
  state.entities.push({ kind: 'obstacle', type, x, y: def.y, w: def.w, h: def.h, hit: false });

  // Reward pickups. Over a ground obstacle they are laid exactly along the path of a jump whose highest point
  // is above the obstacle, so one well-timed jump catches all of them at any running speed.
  if (r() < 0.65) {
    const pnames = Object.keys(PICKUP_TYPES);
    const ptype = r() < 0.15 ? 'jasmine' : pnames[Math.floor(r() * 2)];
    const pd = PICKUP_TYPES[ptype];
    const centre = x + def.w / 2;
    const add = (offset, y, group) => state.entities.push({
      kind: 'pickup', type: ptype, x: centre + state.speed * offset - pd.w / 2, y, w: pd.w, h: pd.h,
      points: pd.points, taken: false, group,
    });
    if (def.action === 'jump') {
      const apex = JUMP_V / GRAVITY; // seconds from take-off to the top
      const group = ++state.groupSeq;
      for (const offset of ARC_OFFSETS) {
        const t = apex + offset;
        const feet = JUMP_V * t - 0.5 * GRAVITY * t * t; // plain arithmetic: identical in every JS engine
        add(offset, feet + BODY_MID - pd.h / 2, group);
      }
    } else {
      for (const offset of [-0.1, 0, 0.1]) add(offset, 10, 0); // low row: slide through it
    }
  }
}

/** When (seconds before/after the top of the jump) each pickup of an arc is met. */
export const ARC_OFFSETS = [-0.26, -0.13, 0, 0.13, 0.26];

export function difficulty(state) {
  return Math.min(1, state.distance / 30000);
}

/**
 * Advance the simulation by dt seconds (dt is clamped by the caller or here).
 */
export function step(state, rawDt) {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.status !== 'running') return state;

  state.tick++;
  state.time += dt;
  state.events.length = 0;

  // speed ramps up with time
  const d = difficulty(state);
  const targetSpeed = START_SPEED + (MAX_SPEED - START_SPEED) * d;
  const slow = state.stumble > 0 ? 0.55 : 1;
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 2);
  const v = state.speed * slow;

  state.distance += v * dt;

  // Player physics
  const p = state.player;
  if (!p.onGround) {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.onGround = true;
      state.events.push('land');
      if (p.wantSlide) p.sliding = true;
      else if (p.buffered) takeOff(state);
    }
  }

  if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
  if (state.stumble > 0) state.stumble = Math.max(0, state.stumble - dt);
  if (state.roarCooldown > 0) state.roarCooldown -= dt;

  // Tiger pressure: slowly closes in, faster later in the run.
  state.gap -= (8 + 22 * d) * dt;

  // Spawning
  state.nextSpawn -= v * dt;
  if (state.nextSpawn <= 0) {
    spawn(state);
    const minGap = 420 + 140 * (1 - d);
    state.nextSpawn = minGap + state.rng() * 380 + v * 0.35;
  }

  // Move entities & collide
  const pb = playerBox(state);
  for (const e of state.entities) {
    e.x -= v * dt;
    if (e.kind === 'pickup') {
      if (!e.taken && overlap(pb, grow(entityBox(e), PICKUP_REACH))) collect(state, e);
    } else if (!e.hit && state.invuln <= 0 && overlap(pb, entityBox(e))) {
      e.hit = true;
      state.hits++;
      state.gap -= HIT_PENALTY;
      state.invuln = INVULN_TIME;
      state.stumble = 0.45;
      state.events.push('hit');
    }
  }
  state.entities = state.entities.filter((e) => e.x + e.w > -120 && !e.taken);

  state.score += (v * dt) / 10;

  // The tiger roars when it gets close
  if (state.gap < 150 && state.roarCooldown <= 0) {
    state.events.push('roar');
    state.roarCooldown = 3;
  }

  if (state.gap <= CATCH_GAP) {
    state.gap = CATCH_GAP;
    state.status = 'over';
    state.overReason = 'caught';
    state.events.push('caught');
  }
  return state;
}

export function displayScore(state) {
  return Math.floor(state.score);
}

export function loadBest(storage) {
  try {
    const n = parseInt(storage?.getItem('puli.best') ?? '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveBest(storage, score) {
  try {
    const best = loadBest(storage);
    if (score > best) {
      storage.setItem('puli.best', String(score));
      return score;
    }
    return best;
  } catch {
    return score;
  }
}

// ---------- replay, save & resume ----------

/** Apply one recorded input. */
export function applyInput(state, code) {
  if (code === INPUT_JUMP) jump(state);
  else if (code === INPUT_SLIDE_ON) setSlide(state, true);
  else if (code === INPUT_SLIDE_OFF) setSlide(state, false);
}

/**
 * Re-run a game from its seed and recorded inputs. Because the simulation is deterministic and fixed-step this
 * reproduces the original run exactly. Used by the server to verify ranked scores and by the client to resume a
 * run after a page reload.
 *  - untilTick: stop after this many ticks (resume); otherwise run until the run ends or maxTicks.
 */
export function replay({ seed, character, inputs }, { maxTicks = MAX_RUN_TICKS, untilTick = null } = {}) {
  const s = createState(seed, character);
  start(s);
  let i = 0;
  const limit = untilTick === null ? maxTicks : Math.min(untilTick, maxTicks);
  while (s.status === 'running' && s.tick < limit) {
    while (i < inputs.length && inputs[i][0] <= s.tick) applyInput(s, inputs[i++][1]);
    step(s, TICK);
  }
  // inputs issued after the last simulated tick (e.g. the pause that released the slide key)
  if (s.status === 'running') while (i < inputs.length && inputs[i][0] <= s.tick) applyInput(s, inputs[i++][1]);
  return s;
}

const isInt = (n) => Number.isInteger(n) && n >= 0;

/** Check the shape of an untrusted recorded run (from localStorage or from a client). */
export function validInputs(inputs, maxLen = 60000) {
  if (!Array.isArray(inputs) || inputs.length > maxLen) return false;
  let prev = 0;
  for (const it of inputs) {
    if (!Array.isArray(it) || it.length !== 2 || !isInt(it[0]) || ![1, 2, 3].includes(it[1])) return false;
    if (it[0] < prev || it[0] > MAX_RUN_TICKS) return false;
    prev = it[0];
  }
  return true;
}

/** Small, JSON-safe description of a run in progress: seed + character + inputs. */
export function serialize(state) {
  return { v: 3, seed: state.seed, character: state.character, tick: state.tick, inputs: state.inputs.map((x) => [...x]) };
}

/** Rebuild a running state from a snapshot by replaying it. Returns null for missing/invalid/finished runs. */
export function restore(snap) {
  try {
    if (!snap || snap.v !== 3 || !Number.isFinite(snap.seed) || !isInt(snap.tick) || snap.tick > MAX_RUN_TICKS) return null;
    if (!isCharacter(snap.character) || !validInputs(snap.inputs)) return null;
    const s = replay(snap, { untilTick: snap.tick });
    return s.status === 'running' && s.tick === snap.tick ? s : null;
  } catch {
    return null;
  }
}

/** Result of replaying a finished run; `valid` only if the player really was caught. */
export function verifyRun(run) {
  if (!Number.isFinite(run?.seed) || !isCharacter(run?.character) || !validInputs(run?.inputs)) return { valid: false, reason: 'bad run data' };
  const s = replay(run);
  if (s.status !== 'over') return { valid: false, reason: 'run did not finish' };
  return { valid: true, score: displayScore(s), ticks: s.tick, seconds: s.tick * TICK, pickups: s.pickups, distance: Math.round(s.distance) };
}
