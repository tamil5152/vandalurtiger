import { describe, it, expect } from 'vitest';
import { CADENCE, cadence, stride } from '../src/gait.js';
import { START_SPEED, MAX_SPEED } from '../src/logic.js';

describe('running cadence', () => {
  it('looks like sprinting: more than two strides a second for people and big cats', () => {
    for (const who of ['man', 'lady', 'tiger', 'tigerRunner', 'cheetah']) expect(CADENCE[who]).toBeGreaterThan(2);
    expect(CADENCE.elephant).toBeLessThan(CADENCE.tiger);
  });
  it('gets quicker as the game speeds up', () => {
    expect(cadence('man', MAX_SPEED)).toBeCloseTo(cadence('man', START_SPEED) * 1.25);
  });
  it('never jumps when the speed changes, and freezes with the clock', () => {
    const run = { speed: START_SPEED };
    const a = stride(run, 'man', 100);
    run.speed = MAX_SPEED;
    const b = stride(run, 'man', 100.01);
    expect((b - a + 1) % 1).toBeCloseTo(0.01 * cadence('man', MAX_SPEED));
    expect(stride(run, 'man', 100.01)).toBe(b);
  });
});
