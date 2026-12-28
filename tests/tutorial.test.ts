import { expect, test } from 'vitest';
import { practice } from '../src/levels/practice';
import { STEP, type Dir } from '../src/sim/constants';
import { LevelRun } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';
import { rateRelease } from '../src/sim/timing';
import { STEPS, Tutorial } from '../src/sim/tutorial';

test('teaches each thing only after the one before it was done', () => {
  const t = new Tutorial();
  const seen = [t.step];
  for (const event of ['aim', 'jump', 'aim', 'cancel', 'combo', 'keys', 'powerball', 'double', 'superBounce', 'superSpeed', 'rewind'] as const) {
    t.on(event);
    if (t.step !== seen.at(-1)) seen.push(t.step);
  }
  expect(seen).toEqual([...STEPS]);
});

test('cancelling early goes back to holding, and jumping does not skip the cancel lesson', () => {
  const t = new Tutorial();
  t.on('aim');
  t.on('cancel');
  expect(t.step).toBe('hold');
  for (const event of ['aim', 'jump', 'aim', 'jump'] as const) t.on(event);
  expect(t.step).toBe('cancel');
});

test('another power does not finish the lesson, and any lesson can be skipped', () => {
  const t = new Tutorial();
  while (t.step !== 'double') t.skip();
  expect(t.power).toBe('double');
  t.on('rewind');
  expect(t.step).toBe('double');
  for (let i = 0; i < 20; i++) t.skip();
  expect(t.step).toBe('done');
  expect(t.power).toBeNull();
});

const wait = (run: LevelRun, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) run.advance(STEP * 1000);
};
const perfectAngles = (run: LevelRun, dir: Dir) =>
  Array.from({ length: 31 }, (_, i) => i * 3).filter((angle) => rateRelease(run, angle, dir, true).next().value === 0);

test.each(Object.keys(SURFACES) as (keyof typeof SURFACES)[])('on %s, a perfect jump is always possible twice in a row', (place) => {
  const run = new LevelRun(practice, SURFACES[place]);
  wait(run, 1);
  for (let jump = 0; jump < 8; jump++) {
    const ways = ([1, -1] as const).flatMap((dir) => perfectAngles(run, dir).map((angle) => ({ angle, dir })));
    expect(ways.length, `jump ${jump} at ${run.world.position.x}`).toBeGreaterThan(0);
    const { angle, dir } = ways[jump % 2 ? 0 : ways.length - 1];
    run.world.jump(angle, dir);
    wait(run, 6);
    expect(run.status).toBe('playing');
    run.refill();
  }
});

test('coins come back, and there is no end to practice', () => {
  const run = new LevelRun(practice, SURFACES.grass);
  run.taken.add(1);
  run.refill();
  expect(run.coins).toBe(0);
  run.give('rewind');
  expect(run.count('rewind')).toBe(1);
  wait(run, 90);
  expect(run.status).toBe('playing');
});
