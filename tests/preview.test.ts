import { expect, test } from 'vitest';
import type { Level } from '../src/levels/testHill';
import { BALL_RADIUS } from '../src/sim/constants';
import { dashes, visiblePath } from '../src/sim/preview';
import { BallWorld } from '../src/sim/world';

const level = (ground: Level['ground']): Level => ({ ground, spawn: { x: 0, y: BALL_RADIUS }, killY: -10 });
const endX = (l: Level, angle: number) => new BallWorld(l).predict(angle, 1).at(-1)!.x;

test('45 degrees goes farther than 30 or 70', () => {
  const flat = level([{ x: -100, y: 0 }, { x: 100, y: 0 }]);
  expect(endX(flat, 45)).toBeGreaterThan(endX(flat, 30));
  expect(endX(flat, 45)).toBeGreaterThan(endX(flat, 70));
});

test('a steep jump clears a peak that a 45 degree jump hits', () => {
  const peak = level([
    { x: -100, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 3.5 }, { x: 3, y: 0 }, { x: 100, y: 0 },
  ]);
  expect(endX(peak, 45)).toBeLessThan(2);
  expect(endX(peak, 75)).toBeGreaterThan(3);
});

test('difficulty trims the path', () => {
  const p = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0 }));
  expect(visiblePath(p, 'easy')).toHaveLength(40);
  expect(visiblePath(p, 'medium')).toHaveLength(20);
  expect(visiblePath(p, 'hard')).toHaveLength(0);
});

test('dashes always reach the end of the path', () => {
  for (const n of [2, 3, 5, 30, 41]) {
    const p = Array.from({ length: n }, (_, i) => ({ x: i, y: 0 }));
    expect(dashes(p).at(-1)![1]).toEqual(p.at(-1));
  }
  expect(dashes([])).toEqual([]);
});
