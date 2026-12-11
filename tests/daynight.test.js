import { describe, it, expect } from 'vitest';
import {
  wrap, advance, nextStage, stageName, chase, darkness, glow, sunHeight, skyColors, DAY_LENGTH,
} from '../src/daynight.js';

describe('day/night cycle', () => {
  it('wraps phases into [0,1)', () => {
    expect(wrap(1)).toBe(0);
    expect(wrap(-0.25)).toBeCloseTo(0.75);
    expect(wrap(2.5)).toBeCloseTo(0.5);
  });
  it('advances with play time and completes a full cycle in DAY_LENGTH seconds', () => {
    expect(advance(0, DAY_LENGTH / 2)).toBeCloseTo(0.5);
    expect(advance(0.9, DAY_LENGTH * 0.2)).toBeCloseTo(0.1);
    expect(advance(0, DAY_LENGTH)).toBeCloseTo(0);
  });
  it('each replay moves to the next stage: day -> dusk -> night -> dawn -> day', () => {
    let p = 0;
    const seen = [stageName(p)];
    for (let i = 0; i < 4; i++) { p = nextStage(p); seen.push(stageName(p)); }
    expect(seen).toEqual(['Day', 'Dusk', 'Night', 'Dawn', 'Day']);
  });
  it('nextStage always moves forward, even mid-stage', () => {
    expect(nextStage(0.3)).toBeCloseTo(0.5);
    expect(nextStage(0.99)).toBeCloseTo(0);
    expect(nextStage(0.25)).toBeCloseTo(0.5);
  });
  it('darkness is 0 at midday, 1 at midnight, and in between at dusk/dawn', () => {
    expect(darkness(0)).toBe(0);
    expect(darkness(0.5)).toBe(1);
    expect(darkness(0.25)).toBeGreaterThan(0);
    expect(darkness(0.25)).toBeLessThan(1);
    expect(darkness(0.25)).toBeCloseTo(darkness(0.75));
  });
  it('glow peaks at sunset and sunrise only', () => {
    expect(glow(0.25)).toBeCloseTo(1);
    expect(glow(0.75)).toBeCloseTo(1);
    expect(glow(0)).toBe(0);
    expect(glow(0.5)).toBe(0);
    expect(sunHeight(0)).toBe(1);
  });
  it('chase eases gradually forward and never jumps or goes backwards', () => {
    let cur = 0;
    const target = 0.25;
    let prev = cur;
    const firstStep = chase(cur, target, 1 / 60) - cur;
    expect(firstStep).toBeGreaterThan(0);
    expect(firstStep).toBeLessThan(0.25 / 10);
    for (let i = 0; i < 600; i++) { cur = chase(cur, target, 1 / 60); expect(cur).toBeGreaterThanOrEqual(prev - 1e-9); prev = cur; }
    expect(cur).toBeCloseTo(target, 3);
  });
  it('chase works across the wrap-around (night -> day)', () => {
    let cur = 0.9;
    for (let i = 0; i < 600; i++) cur = chase(cur, 0.05, 1 / 60);
    expect(cur).toBeCloseTo(0.05, 3);
  });
  it('sky colours change from bright day to deep night and are valid css', () => {
    const day = skyColors(0), night = skyColors(0.5);
    for (const c of [day.top, day.mid, day.bot, night.top]) expect(c).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    const lum = (c) => c.match(/\d+/g).map(Number).reduce((a, b) => a + b, 0);
    expect(lum(day.top)).toBeGreaterThan(lum(night.top) * 3);
    expect(skyColors(1).top).toBe(skyColors(0).top);
  });
});
