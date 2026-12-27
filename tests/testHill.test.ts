import { expect, test } from 'vitest';
import { testHill } from '../src/levels/testHill';
import { BALL_RADIUS } from '../src/sim/constants';
import { BallWorld } from '../src/sim/world';

/** Every start spot and angle whose flight ends past x, standing on flat ground at height y. */
const winningAngles = (fromX: number, toX: number, y: number, pastX: number) => {
  const wins = new Set<number>();
  for (let x = fromX; x <= toX; x += 0.1) {
    for (let a = 5; a <= 85; a += 5) {
      const path = new BallWorld({ ...testHill, spawn: { x, y: y + BALL_RADIUS } }).predict(a, 1);
      const end = path.at(-1)!;
      if (end.x > pastX && end.y > y) wins.add(a);
    }
  }
  return [...wins].sort((a, b) => a - b);
};

test('the tall peak can only be cleared with a steep jump', () => {
  const angles = winningAngles(17.5, 23.5, 4, 26);
  expect(angles.length).toBeGreaterThan(0);
  expect(angles[0]).toBeGreaterThan(50);
});

test('the gap can be cleared with base power', () => {
  expect(winningAngles(27.5, 32.5, 4, 39)).toContain(45);
});
