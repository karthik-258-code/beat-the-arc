import { expect, test } from 'vitest';
import { level1 } from '../src/levels/level1';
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

test('every coin in level 1 is above the ground and off the walls', () => {
  for (const c of level1.coins) {
    const i = level1.ground.findIndex((p, n) => n > 0 && level1.ground[n - 1].x < c.x && c.x <= p.x);
    const [a, b] = [level1.ground[i - 1], level1.ground[i]];
    const ground = a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x);
    expect(c.y - ground, `coin at ${c.x}`).toBeGreaterThan(0.4);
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

test.each(['grass', 'canyon', 'ice'] as const)('level 1 can be finished in time with the base ball: %s', (place) => {
  const surface = SURFACES[place];
  const r = new LevelRun(level1, surface);
  const tried: string[] = [];
  let lastX = -Infinity;
  while (r.status === 'playing') {
    r.advance(MS);
    if (!r.world.settled || Math.abs(r.world.velocity.x) > 0.6) continue;
    // Look a few seconds ahead for each angle and take the one that gets farthest right.
    const from = r.world.position.x;
    let best = { angle: 45, x: -Infinity };
    for (let angle = 25; angle <= 85; angle += 10) {
      const look = new LevelRun({ ...level1, spawn: r.world.position, blocks: r.world.blocks }, surface);
      for (let i = 0; i < 12; i++) look.advance(MS);
      if (!look.world.jump(angle, 1)) continue;
      for (let i = 0; i < 300 && look.status === 'playing'; i++) look.advance(MS);
      const x = look.status === 'won' ? 999 : look.world.position.x;
      if (x > best.x) best = { angle, x };
    }
    tried.push(`${r.world.position.x.toFixed(1)}@${best.angle}`);
    // Stuck at the foot of something steep: jump back for a run-up, as a player would.
    if (Math.abs(from - lastX) < 0.5) r.world.jump(60, -1);
    else r.world.jump(best.angle, 1);
    lastX = from;
  }
  expect(r.status, tried.join(' ')).toBe('won');
  expect(r.secondsLeft, tried.join(' ')).toBeGreaterThan(8);
});
