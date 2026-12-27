import { expect, test } from 'vitest';
import { jumpVelocity } from '../src/sim/aim';
import { BALL_RADIUS } from '../src/sim/constants';
import { predictPath, visiblePath } from '../src/sim/preview';

const flat = [{ x: -100, y: 0 }, { x: 100, y: 0 }];
const start = { x: 0, y: BALL_RADIUS };

test('45 degrees goes farther than 30 or 70', () => {
  const range = (a: number) => predictPath(start, jumpVelocity(a, 1, 14), flat).at(-1)!.x;
  expect(range(45)).toBeGreaterThan(range(30));
  expect(range(45)).toBeGreaterThan(range(70));
});

test('a steep jump clears a peak that a 45 degree jump hits', () => {
  const peak = [
    { x: -100, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 3.5 }, { x: 3, y: 0 }, { x: 100, y: 0 },
  ];
  const end = (a: number) => predictPath(start, jumpVelocity(a, 1, 14), peak).at(-1)!.x;
  expect(end(45)).toBeLessThan(2);
  expect(end(75)).toBeGreaterThan(3);
});

test('difficulty trims the path', () => {
  const p = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0 }));
  expect(visiblePath(p, 'easy')).toHaveLength(40);
  expect(visiblePath(p, 'medium')).toHaveLength(10);
  expect(visiblePath(p, 'hard')).toHaveLength(0);
});
