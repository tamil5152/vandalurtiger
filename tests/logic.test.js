import { describe, it, expect } from 'vitest';
import {
  createState, start, step, jump, setSlide, spawn, overlap, playerBox, entityBox,
  mulberry32, loadBest, saveBest, displayScore,
  START_GAP, MAX_GAP, CATCH_GAP, HIT_PENALTY, INVULN_TIME, GROUND_Y, PLAYER_X,
  START_SPEED, MAX_SPEED, OBSTACLE_TYPES, serialize, restore, replay, verifyRun, TICK, CHARACTERS, isCharacter, DEFAULT_CHARACTER,
} from '../src/logic.js';

const running = (seed = 1) => { const s = createState(seed); start(s); return s; };
const run = (s, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) step(s, dt); return s; };
const memStore = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

describe('rng', () => {
  it('is deterministic per seed and within [0,1)', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 50; i++) { const v = a(); expect(v).toBe(b()); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});

describe('state lifecycle', () => {
  it('starts in ready and does not advance until started', () => {
    const s = createState(1);
    expect(s.status).toBe('ready');
    step(s, 0.016);
    expect(s.distance).toBe(0);
    start(s);
    expect(s.status).toBe('running');
    step(s, 0.016);
    expect(s.distance).toBeGreaterThan(0);
  });
  it('clamps huge dt so tab-switches cannot teleport', () => {
    const s = running();
    step(s, 10);
    expect(s.time).toBeLessThanOrEqual(0.05 + 1e-9);
  });
});

describe('jumping & sliding', () => {
  it('jumps up then lands back on the ground', () => {
    const s = running();
    expect(jump(s)).toBe(true);
    step(s, 0.1);
    expect(s.player.y).toBeGreaterThan(0);
    expect(s.player.onGround).toBe(false);
    run(s, 1.2);
    expect(s.player.y).toBe(0);
    expect(s.player.onGround).toBe(true);
  });
  it('cannot double jump', () => {
    const s = running();
    jump(s); step(s, 0.1);
    expect(jump(s)).toBe(false);
  });
  it('cannot jump when not running', () => {
    expect(jump(createState(1))).toBe(false);
  });
  it('sliding shrinks the hitbox and releases', () => {
    const s = running();
    const stand = playerBox(s).h;
    setSlide(s, true);
    expect(s.player.sliding).toBe(true);
    expect(playerBox(s).h).toBeLessThan(stand);
    setSlide(s, false);
    expect(s.player.sliding).toBe(false);
  });
  it('peak jump height clears the tallest ground obstacle', () => {
    const s = running(); jump(s);
    let peak = 0;
    for (let i = 0; i < 90; i++) { step(s, 1 / 60); peak = Math.max(peak, s.player.y); }
    const tallest = Math.max(...Object.values(OBSTACLE_TYPES).filter((o) => o.action === 'jump').map((o) => o.h));
    expect(peak).toBeGreaterThan(tallest + 40);
  });
});

describe('collisions', () => {
  const place = (s, type, x = PLAYER_X - 20) => {
    const d = OBSTACLE_TYPES[type];
    s.entities.push({ kind: 'obstacle', type, x, y: d.y, w: d.w, h: d.h, hit: false });
  };
  it('overlap helper works', () => {
    expect(overlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 })).toBe(false);
  });
  it('hitting a rock costs distance to the tiger and grants invulnerability', () => {
    const s = running(); s.nextSpawn = 1e9;
    place(s, 'rock');
    const g = s.gap;
    step(s, 0.016);
    expect(s.hits).toBe(1);
    expect(s.gap).toBeLessThan(g - HIT_PENALTY + 5);
    expect(s.invuln).toBeGreaterThan(INVULN_TIME - 0.1);
    expect(s.events).toContain('hit');
  });
  it('does not double-hit while invulnerable', () => {
    const s = running(); s.nextSpawn = 1e9;
    place(s, 'rock'); place(s, 'pot');
    step(s, 0.016);
    expect(s.hits).toBe(1);
  });
  it('jumping clears a rock', () => {
    const s = running(); s.nextSpawn = 1e9; s.gap = 300;
    jump(s); run(s, 0.25);
    place(s, 'rock', PLAYER_X + 10);
    run(s, 0.3, 1 / 120);
    expect(s.hits).toBe(0);
  });
  it('standing hits the hanging garland but sliding passes under it', () => {
    const a = running(); a.nextSpawn = 1e9; place(a, 'frond'); step(a, 0.016);
    expect(a.hits).toBe(1);
    const b = running(); b.nextSpawn = 1e9; setSlide(b, true); place(b, 'frond'); step(b, 0.016);
    expect(b.hits).toBe(0);
  });
  it('entityBox matches ground-relative geometry', () => {
    const box = entityBox({ kind: 'obstacle', x: 100, y: 0, w: 50, h: 40 });
    expect(box.y + box.h).toBeLessThanOrEqual(GROUND_Y);
  });
});

describe('pickups', () => {
  it('collecting pushes the tiger back, adds score, and never exceeds MAX_GAP', () => {
    const s = running(); s.nextSpawn = 1e9; s.gap = 200;
    s.entities.push({ kind: 'pickup', type: 'coconut', x: PLAYER_X - 10, y: 20, w: 34, h: 34, points: 50, taken: false });
    step(s, 0.016);
    expect(s.pickups).toBe(1);
    expect(s.gap).toBeGreaterThan(200);
    expect(s.score).toBeGreaterThanOrEqual(50);
    expect(s.events).toContain('pickup');
    s.gap = MAX_GAP - 1;
    s.entities.push({ kind: 'pickup', type: 'banana', x: PLAYER_X - 10, y: 20, w: 38, h: 30, points: 50, taken: false });
    step(s, 0.016);
    expect(s.gap).toBeLessThanOrEqual(MAX_GAP);
  });
});

describe('tiger', () => {
  it('slowly closes in when the player does nothing useful, eventually catching them', () => {
    const s = running(); s.nextSpawn = 1e9; // no obstacles, no pickups
    run(s, 60);
    expect(s.status).toBe('over');
    expect(s.overReason).toBe('caught');
    expect(s.events).toContain('caught');
  });
  it('catches the player when a hit leaves the gap at or below CATCH_GAP', () => {
    const s = running(); s.nextSpawn = 1e9; s.gap = CATCH_GAP + 60;
    s.entities.push({ kind: 'obstacle', type: 'rock', x: PLAYER_X - 20, y: 0, w: 54, h: 44, hit: false });
    step(s, 0.016);
    expect(s.status).toBe('over');
    expect(s.gap).toBe(CATCH_GAP);
  });
  it('roars when close (with cooldown)', () => {
    const s = running(); s.nextSpawn = 1e9; s.gap = 120;
    step(s, 0.016);
    expect(s.events).toContain('roar');
    step(s, 0.016);
    expect(s.events).not.toContain('roar');
  });
  it('freezes once the game is over', () => {
    const s = running(); s.gap = CATCH_GAP + 0.1; run(s, 1);
    expect(s.status).toBe('over');
    const d = s.distance; run(s, 1);
    expect(s.distance).toBe(d);
  });
});

describe('spawning & pacing', () => {
  it('spawns obstacles off-screen to the right and is deterministic per seed', () => {
    const a = running(7), b = running(7);
    run(a, 10); run(b, 10);
    expect(a.entities.map((e) => e.type)).toEqual(b.entities.map((e) => e.type));
    const s = running(3); spawn(s);
    expect(s.entities[0].x).toBeGreaterThan(960);
  });
  it('speed ramps up but stays within bounds', () => {
    const s = running(); s.nextSpawn = 1e9; s.gap = 1e9;
    const v0 = s.speed;
    run(s, 60);
    expect(s.speed).toBeGreaterThan(v0);
    expect(s.speed).toBeLessThanOrEqual(MAX_SPEED + 1e-6);
    expect(v0).toBe(START_SPEED);
  });
  it('removes entities that have scrolled past', () => {
    const s = running(2); run(s, 25);
    expect(s.entities.every((e) => e.x + e.w > -120)).toBe(true);
  });
  it('a perfect bot (jump rocks, slide garlands) survives a long run', () => {
    const s = running(11);
    for (let i = 0; i < 60 * 90 && s.status === 'running'; i++) {
      // look ahead for the nearest obstacle
      const next = s.entities
        .filter((e) => e.kind === 'obstacle' && e.x + e.w > PLAYER_X - 30)
        .sort((a, b) => a.x - b.x)[0];
      const dx = next ? next.x - PLAYER_X : 1e9;
      const reach = s.speed * 0.22;
      if (next && dx < reach + 20 && dx > -10) {
        if (OBSTACLE_TYPES[next.type].action === 'jump') jump(s);
        else setSlide(s, true);
      } else if (next && next.x + next.w < PLAYER_X - 24) setSlide(s, false);
      else if (!next || dx > reach + 80) setSlide(s, false);
      step(s, 1 / 60);
    }
    expect(s.status).toBe('running');
    expect(s.hits).toBeLessThanOrEqual(3);
  });
  it('START_GAP leaves room above the catch distance', () => {
    expect(START_GAP).toBeGreaterThan(CATCH_GAP * 3);
  });
});

describe('best score storage', () => {
  it('saves only improvements and tolerates garbage / missing storage', () => {
    const st = memStore();
    expect(loadBest(st)).toBe(0);
    expect(saveBest(st, 120)).toBe(120);
    expect(saveBest(st, 80)).toBe(120);
    st.setItem('puli.best', 'abc');
    expect(loadBest(st)).toBe(0);
    expect(loadBest(null)).toBe(0);
    expect(() => saveBest(null, 5)).not.toThrow();
  });
  it('displayScore floors', () => {
    expect(displayScore({ score: 12.9 })).toBe(12);
  });
});

describe('replay, save and resume (reload / tab switch)', () => {
  it('is deterministic: the same seed and inputs always give the same run', () => {
    const play = () => {
      const s = createState(5, 'man'); start(s);
      for (let i = 0; i < 4000 && s.status === 'running'; i++) { if (i % 250 === 100) jump(s); step(s, TICK); }
      return s;
    };
    const a = play(), b = play();
    expect(b.score).toBe(a.score);
    expect(b.tick).toBe(a.tick);
    expect(b.distance).toBe(a.distance);
  });
  it('replaying the recorded inputs reproduces the run exactly', () => {
    const s = createState(9, 'lady'); start(s);
    for (let i = 0; i < 6000 && s.status === 'running'; i++) {
      if (i % 200 === 50) jump(s);
      if (i % 700 === 400) setSlide(s, true);
      if (i % 700 === 560) setSlide(s, false);
      step(s, TICK);
    }
    const r = replay({ seed: 9, character: 'lady', inputs: s.inputs });
    expect(r.status).toBe(s.status);
    expect(r.tick).toBe(s.tick);
    expect(r.score).toBe(s.score);
    expect(r.gap).toBe(s.gap);
    expect(r.entities).toEqual(s.entities);
    expect(r.inputs).toEqual(s.inputs);
  });
  it('records only real inputs, with the tick they happened on', () => {
    const s = createState(1, 'man'); start(s);
    step(s, TICK); step(s, TICK);
    jump(s);
    expect(jump(s)).toBe(false); // in the air: ignored and not recorded
    setSlide(s, true);
    expect(s.inputs).toEqual([[2, 1], [2, 2]]);
  });
  it('a run survives a JSON round trip and resumes where it was', () => {
    const a = running(5);
    for (let i = 0; i < 300; i++) { if (i === 120) jump(a); step(a, TICK); } // obstacles on screen, tiger still far
    const snap = JSON.parse(JSON.stringify(serialize(a)));
    const b = restore(snap);
    expect(b).not.toBeNull();
    expect(b.status).toBe('running');
    expect(b.tick).toBe(a.tick);
    expect(b.distance).toBe(a.distance);
    expect(b.score).toBe(a.score);
    expect(b.entities).toEqual(a.entities);
    for (let i = 0; i < 600; i++) { step(a, TICK); step(b, TICK); }
    expect(b.status).toBe(a.status);
    expect(b.distance).toBe(a.distance);
    expect(b.gap).toBe(a.gap);
  });
  it('rejects missing, finished or corrupted snapshots', () => {
    expect(restore(null)).toBeNull();
    expect(restore({})).toBeNull();
    const snap = serialize(running(1));
    expect(restore({ ...snap, v: 1 })).toBeNull();
    expect(restore({ ...snap, character: 'nope' })).toBeNull();
    expect(restore({ ...snap, tick: -1 })).toBeNull();
    expect(restore({ ...snap, inputs: [[5, 9]] })).toBeNull();
    expect(restore({ ...snap, inputs: [[9, 1], [3, 1]] })).toBeNull(); // out of order
    expect(restore({ ...snap, tick: 9e9 })).toBeNull();
    // a snapshot that claims more ticks than the run actually survives
    expect(restore({ ...snap, tick: 120 * 60 * 20 })).toBeNull();
  });
  it('verifyRun accepts a finished run and rejects unfinished or malformed ones', () => {
    const s = running(8);
    while (s.status === 'running') step(s, TICK);
    const ok = verifyRun({ seed: 8, character: 'man', inputs: s.inputs });
    expect(ok.valid).toBe(true);
    expect(ok.score).toBe(displayScore(s));
    expect(verifyRun({ seed: 8, character: 'man', inputs: 'x' }).valid).toBe(false);
    expect(verifyRun({ seed: 'a', character: 'man', inputs: [] }).valid).toBe(false);
  });
  it('time does not pass when the caller stops stepping (paused)', () => {
    const s = running(2); run(s, 2);
    const d = s.distance;
    step(s, 30); // a huge dt (hidden tab) is clamped
    expect(s.distance - d).toBeLessThan(380 * 0.06);
  });
});

describe('character selection', () => {
  const runningAs = (id, seed = 1) => { const s = createState(seed, id); start(s); return s; };
  it('offers man, lady, tiger and cheetah chase, each with a chaser', () => {
    expect(Object.keys(CHARACTERS)).toEqual(['man', 'lady', 'tiger', 'cheetah']);
    expect(CHARACTERS.cheetah.chaser).toBe('cheetah');
    expect(CHARACTERS.man.chaser).toBe('tiger');
    expect(CHARACTERS.lady.chaser).toBe('tiger');
    expect(CHARACTERS.tiger.runner).toBe('tiger');
    expect(CHARACTERS.tiger.chaser).toBe('elephant');
  });
  it('defaults to the man and ignores unknown ids', () => {
    expect(createState(1).character).toBe(DEFAULT_CHARACTER);
    expect(createState(1, 'dragon').character).toBe(DEFAULT_CHARACTER);
    expect(createState(1, 'lady').character).toBe('lady');
    expect(isCharacter('tiger')).toBe(true);
    expect(isCharacter('constructor')).toBe(false);
  });
  it('the tiger has a wider, lower hitbox than the humans', () => {
    const t = playerBox(runningAs('tiger')), m = playerBox(runningAs('man'));
    expect(t.w).toBeGreaterThan(m.w);
    expect(t.h).toBeLessThan(m.h);
  });
  it.each(['man', 'lady', 'tiger', 'cheetah'])('%s can slide under the garland but is hit when standing', (id) => {
    const hit = (slide) => {
      const s = runningAs(id); s.nextSpawn = 1e9;
      if (slide) setSlide(s, true);
      s.entities.push({ kind: 'obstacle', type: 'frond', x: PLAYER_X - 20, y: 62, w: 90, h: 46, hit: false });
      step(s, 0.016);
      return s.hits;
    };
    expect(hit(false)).toBe(1);
    expect(hit(true)).toBe(0);
  });
  it.each(['man', 'lady', 'tiger', 'cheetah'])('%s can jump over every ground obstacle', (id) => {
    for (const type of ['rock', 'pot', 'cart', 'cow']) {
      const s = runningAs(id); s.nextSpawn = 1e9; s.gap = 300;
      const d = OBSTACLE_TYPES[type];
      s.entities.push({ kind: 'obstacle', type, x: 700, y: 0, w: d.w, h: d.h, hit: false });
      for (let i = 0; i < 60 * 3; i++) {
        const e = s.entities.find((x) => x.type === type);
        if (e && e.x - PLAYER_X < s.speed * 0.2 && e.x - PLAYER_X > 0) jump(s);
        step(s, 1 / 60);
      }
      expect(s.hits, `${id} vs ${type}`).toBe(0);
    }
  });
  it.each(['man', 'lady', 'tiger', 'cheetah'])('a perfect bot survives a long run as %s', (id) => {
    const s = runningAs(id, 21);
    for (let i = 0; i < 60 * 90 && s.status === 'running'; i++) {
      const next = s.entities.filter((e) => e.kind === 'obstacle' && e.x + e.w > PLAYER_X - 40).sort((a, b) => a.x - b.x)[0];
      const dx = next ? next.x - PLAYER_X : 1e9;
      const reach = s.speed * 0.2;
      if (next && dx < reach + 20 && dx > -10) {
        if (OBSTACLE_TYPES[next.type].action === 'jump') jump(s); else setSlide(s, true);
      } else if (!next || dx > reach + 80 || next.x + next.w < PLAYER_X - 44) setSlide(s, false);
      step(s, 1 / 60);
    }
    expect(s.status).toBe('running');
  });
  it('the chosen character survives save and restore', () => {
    const snap = JSON.parse(JSON.stringify(serialize(runningAs('tiger'))));
    expect(snap.character).toBe('tiger');
    expect(restore(snap).character).toBe('tiger');
  });
});

// ---------- perfect collecting jump ----------
import { JUMP_V as _JV, GRAVITY as _G, PERFECT_BONUS, ARC_OFFSETS } from '../src/logic.js';

/** Put one rock with a pickup arc in front of the runner and jump `late` seconds off the ideal moment. */
function arcRun(character, speed, late = 0) {
  const s = createState(1, character); start(s);
  s.speed = speed;
  s.distance = ((speed - START_SPEED) / (MAX_SPEED - START_SPEED)) * 30000; // keeps the speed where we set it
  const rolls = [0.5, 0.0, 0.1, 0.9, 0.1]; // obstacle roll, type = rock, pickups yes, not jasmine, coconut
  s.rng = () => rolls.shift() ?? 0.5;
  spawn(s);
  s.nextSpawn = 1e9;
  const rock = s.entities.find((e) => e.kind === 'obstacle');
  const total = s.entities.filter((e) => e.kind === 'pickup').length;
  let jumped = false, perfect = false;
  for (let i = 0; i < 120 * 5 && s.status === 'running'; i++) {
    const timeToRock = (rock.x + rock.w / 2 - PLAYER_X) / s.speed;
    if (!jumped && timeToRock <= _JV / _G - late) jumped = jump(s);
    step(s, TICK);
    if (s.events.includes('perfect')) perfect = true;
  }
  return { total, caught: s.pickups, perfect, hits: s.hits, score: s.score };
}

describe('pickup arcs follow the jump', () => {
  const speeds = [START_SPEED, 520, MAX_SPEED];
  const ids = Object.keys(CHARACTERS);
  it.each(ids.flatMap((id) => speeds.map((v) => [id, v])))('one jump catches all of them (%s at %i px/s)', (id, v) => {
    const r = arcRun(id, v);
    expect(r.total).toBe(ARC_OFFSETS.length);
    expect(r.caught).toBe(r.total);
    expect(r.perfect).toBe(true);
    expect(r.hits).toBe(0);
    expect(r.score).toBeGreaterThan(PERFECT_BONUS);
  });
  it.each([-0.08, -0.04, 0.04, 0.08])('is forgiving when the jump is %f s off', (late) => {
    for (const id of ids) for (const v of speeds) expect(arcRun(id, v, late).caught).toBe(ARC_OFFSETS.length);
  });
  it('cannot be collected just by running under the arc', () => {
    for (const id of ids) {
      const r = arcRun(id, START_SPEED, -10); // never jumps in time
      expect(r.caught).toBe(0);
    }
  });
});

describe('early jump press', () => {
  it('pressed just before landing, it jumps again on touchdown and replays identically', () => {
    const s = createState(5); start(s);
    s.nextSpawn = 1e9;
    jump(s);
    while (!(s.player.vy < 0 && s.player.y < 50)) step(s, TICK);
    expect(jump(s)).toBe(false); // still in the air
    let jumps = 0;
    for (let i = 0; i < 40; i++) { step(s, TICK); if (s.events.includes('jump')) jumps++; }
    expect(jumps).toBe(1);
    expect(s.player.onGround).toBe(false);
    expect(s.inputs.length).toBe(2);
  });
});
