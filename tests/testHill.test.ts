import { expect, test } from 'vitest';
import { testHill } from '../src/levels/testHill';
import { BALL_RADIUS } from '../src/sim/constants';
import { SURFACES, type Surface } from '../src/sim/surface';
import { BallWorld } from '../src/sim/world';

const surfaces = Object.entries(SURFACES);

/** Every start spot and angle whose flight ends past x, standing on flat ground at height y. */
const winningAngles = (surface: Surface, fromX: number, toX: number, y: number, pastX: number) => {
  const wins = new Set<number>();
  for (let x = fromX; x <= toX; x += 0.1) {
    for (let a = 5; a <= 85; a += 5) {
      const path = new BallWorld({ ...testHill, spawn: { x, y: y + BALL_RADIUS } }, surface).predict(a, 1);
      const end = path.at(-1)!;
      if (end.x > pastX && end.y > y) wins.add(a);
    }
  }
  return [...wins].sort((a, b) => a - b);
};

// Low gravity makes every jump higher, so the moon is left out here.
test.each(surfaces.filter(([, { gravity }]) => gravity === 1))('the tall peak can only be cleared with a steep jump: %s', (_, surface) => {
  const angles = winningAngles(surface, 17.5, 23.5, 4, 26);
  expect(angles.length).toBeGreaterThan(0);
  expect(angles[0]).toBeGreaterThanOrEqual(50);
});

test.each(surfaces)('the gap can be cleared with base power: %s', (_, surface) => {
  expect(winningAngles(surface, 27.5, 32.5, 4, 39)).toContain(45);
});
