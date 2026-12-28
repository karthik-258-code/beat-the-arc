import { expect, test } from 'vitest';
import { ALL_LEVELS, LEVELS } from '../src/levels';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { LevelRun, levelScore, type GoalLevel } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';

const MS = STEP * 1000;
const tiny: GoalLevel = {
  ground: [{ x: -50, y: 0 }, { x: 50, y: 0 }],
  spawn: { x: 0, y: BALL_RADIUS },
  killY: -10,
  seconds: 5,
  coins: [{ x: 0, y: 2 }, { x: 0, y: 3 }, { x: 30, y: 1 }],
  star: { x: 12, y: 0.5 },
  powerups: [],
};
const go = (r: LevelRun, ms: number) => {
  for (let t = 0; t < ms; t += MS) r.advance(MS);
};

test('score is coins kept minus jumps, and never below zero', () => {
  expect(levelScore(5, 4)).toBe(400);
  expect(levelScore(0, 3)).toBe(0);
});

test('touching coins collects each once', () => {
  const r = new LevelRun(tiny, SURFACES.grass);
  go(r, 500);
  r.world.jump(90, 1);
  go(r, 1500);
  expect(r.coins).toBe(2);
  expect(r.score).toBe(175);
});

test('reaching the star wins and stops the clock', () => {
  const r = new LevelRun(tiny, SURFACES.grass);
  go(r, 300);
  r.world.jump(45, 1);
  go(r, 4000);
  expect(r.status).toBe('won');
  const left = r.secondsLeft;
  expect(left).toBeGreaterThan(0);
  go(r, 1000);
  expect(r.secondsLeft).toBe(left);
});

test.each(ALL_LEVELS.map(({ place, number, level }) => [place, number, level] as const))('coins and powerups in %s level %i are above the ground', (_, __, level) => {
  for (const c of [...level.coins, ...level.powerups]) {
    const i = level.ground.findIndex((p, n) => n > 0 && level.ground[n - 1].x < c.x && c.x <= p.x);
    const [a, b] = [level.ground[i - 1], level.ground[i]];
    const ground = a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x);
    expect(c.y - ground, `item at ${c.x}`).toBeGreaterThan(0.4);
  }
});

test('running out of time loses the coins', () => {
  const r = new LevelRun(tiny, SURFACES.grass);
  go(r, 500);
  r.world.jump(90, 1);
  go(r, 5000);
  expect(r.status).toBe('lost');
  expect(r.secondsLeft).toBe(0);
  expect(r.coins).toBe(0);
  expect(r.score).toBe(0);
});

test('after a win the ball rolls on, but nothing more is counted', () => {
  const run = new LevelRun({ ...LEVELS.grass[0], coins: [{ x: 3, y: 0.4 }], star: { x: 0.5, y: 0.4 } }, SURFACES.grass);
  run.advance(STEP * 1000);
  expect(run.status).toBe('won');
  const left = run.secondsLeft;
  run.world.jump(20, 1);
  for (let i = 0; i < 90; i++) run.advance(STEP * 1000);
  expect(run.world.position.x).toBeGreaterThan(3);
  expect([run.status, run.taken.size, run.secondsLeft]).toEqual(['won', 0, left]);
});
