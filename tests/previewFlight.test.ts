import { expect, test } from 'vitest';
import { testHill } from '../src/levels/testHill';
import { STEP } from '../src/sim/constants';
import { SURFACES } from '../src/sim/surface';
import { BallWorld } from '../src/sim/world';

const MS = STEP * 1000;
const run = (w: BallWorld, ms: number) => {
  for (let t = 0; t < ms; t += MS) w.advance(MS);
};

const cases = (['grass', 'canyon', 'ice', 'lava', 'moon'] as const).flatMap((place) =>
  ([1, -1] as const).flatMap((dir) => [
    { place, dir, side: 'left', from: -9, to: 22 },
    { place, dir, side: 'right', from: 22, to: 53 },
  ]),
);

test.each(cases)('preview matches the real flight all over the hill: $place, $side half, direction $dir', ({ place, dir, from, to }) => {
  const misses: string[] = [];
  let flights = 0;
  for (let x = from; x <= to; x += place === 'grass' ? 0.7 : 1.3) {
    if (x > 32.5 && x < 39.5) continue; // the gap
    const start = new BallWorld({ ...testHill, spawn: { x, y: 12 } }, SURFACES[place]);
    run(start, 5000);
    const spawn = start.position;
    for (let angle = 10; angle <= 85; angle += 15) {
      const w = new BallWorld({ ...testHill, spawn }, SURFACES[place]);
      run(w, 400);
      if (!w.canJump()) continue;
      flights++;
      const path = w.predict(angle, dir);
      w.jump(angle, dir);
      for (const p of path.slice(1)) {
        w.advance(MS);
        if (Math.hypot(w.position.x - p.x, w.position.y - p.y) > 0.02) {
          misses.push(`x=${x.toFixed(1)} angle=${angle}`);
          break;
        }
      }
    }
  }
  expect(misses).toEqual([]);
  expect(flights).toBeGreaterThan(75);
});
