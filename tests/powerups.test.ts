import { expect, test } from 'vitest';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { LevelRun, type GoalLevel } from '../src/sim/levelRun';
import type { PowerupId } from '../src/sim/powerups';
import { SURFACES } from '../src/sim/surface';

const MS = STEP * 1000;
const go = (r: LevelRun, ms: number) => {
  for (let t = 0; t < ms; t += MS) r.advance(MS);
};
const field = (powerups: GoalLevel['powerups'] = []): GoalLevel => ({
  ground: [{ x: -200, y: 0 }, { x: 200, y: 0 }],
  spawn: { x: 0, y: BALL_RADIUS },
  killY: -10, seconds: 60, coins: [], star: { x: 150, y: 0 }, powerups,
});
const holding = (id: PowerupId) => {
  const r = new LevelRun(field([{ id, x: 0, y: 0.5 }]), SURFACES.grass);
  go(r, 500);
  expect(r.count(id)).toBe(1);
  return r;
};

test('powerups stack: different ones side by side, the same one counted', () => {
  const spots = [{ id: 'rewind', x: 0, y: 0.5 }, { id: 'double', x: 0, y: 3 }, { id: 'rewind', x: 0, y: 2 }] as const;
  const r = new LevelRun(field([...spots]), SURFACES.grass, undefined, 'double');
  expect(r.count('double')).toBe(1); // the one picked before the run
  go(r, 300);
  expect(r.count('rewind')).toBe(1);
  r.world.jump(90, 1);
  go(r, 2500);
  expect([r.count('rewind'), r.count('double'), r.takenPowerups.size]).toEqual([2, 2, 3]);
  expect(r.use('rewind')).toBe(true);
  expect([r.count('rewind'), r.count('double')]).toEqual([1, 2]);
  expect(r.use('powerball')).toBe(false); // not held
});

test('two powers can be ready at once, but the same one is not wasted twice', () => {
  const r = new LevelRun(field([{ id: 'powerball', x: 0, y: 0.5 }, { id: 'superBounce', x: 0, y: 0.5 }]), SURFACES.grass, undefined, 'powerball');
  go(r, 300);
  expect(r.use('powerball')).toBe(true);
  expect(r.use('powerball')).toBe(false);
  expect(r.count('powerball')).toBe(1);
  expect(r.use('superBounce')).toBe(true);
  expect([r.world.powerArmed, r.world.bounceArmed]).toEqual([true, true]);
});

test('powerball makes one jump go farther, and the preview shows it', () => {
  const r = holding('powerball');
  const normal = r.world.predict(45, 1).at(-1)!.x;
  expect(r.use('powerball')).toBe(true);
  expect(r.count('powerball')).toBe(0);
  const path = r.world.predict(45, 1);
  expect(path.at(-1)!.x).toBeGreaterThan(normal * 1.3);
  r.world.jump(45, 1);
  for (const p of path.slice(1)) {
    r.advance(MS);
    expect(Math.hypot(r.world.position.x - p.x, r.world.position.y - p.y)).toBeLessThan(0.02);
  }
  go(r, 5000);
  expect(r.world.predict(45, 1).at(-1)!.x - r.world.position.x).toBeLessThan(normal * 1.05);
});

test('double jump works once in the air and does not count as a jump', () => {
  const r = holding('double');
  expect(r.doubleJump(1)).toBe(false); // on the ground it is kept
  expect(r.count('double')).toBe(1);
  r.world.jump(60, 1);
  go(r, 500);
  expect(r.doubleJump(-1)).toBe(true);
  expect(r.world.velocity.y).toBeGreaterThan(8);
  expect(r.world.velocity.x).toBeLessThan(0);
  expect(r.world.jumps).toBe(1);
  expect(r.doubleJump(1)).toBe(false);
});

test('rewind goes back to where the last jump started, even after coming to rest', () => {
  const r = holding('rewind');
  expect(r.use('rewind')).toBe(false); // nothing to go back to yet
  r.world.jump(45, 1);
  go(r, 6000);
  expect(r.world.resting).toBe(true);
  expect(r.world.position.x).toBeGreaterThan(5);
  expect(r.use('rewind')).toBe(true);
  expect(Math.abs(r.world.position.x)).toBeLessThan(0.1);
  expect(r.world.canJump()).toBe(true);
  expect(r.world.jumps).toBe(1);
});

test('super bounce throws the ball back up once', () => {
  const r = holding('superBounce');
  r.use('superBounce');
  r.world.jump(80, 1);
  const peaks: number[] = [];
  let last = 0;
  let rising = true;
  for (let i = 0; i < 400; i++) {
    r.advance(MS);
    const { y } = r.world.position;
    if (rising && y < last) peaks.push(last);
    rising = y > last;
    last = y;
  }
  expect(peaks[1]).toBeGreaterThan(peaks[0] * 0.75);
  expect(peaks[2]).toBeLessThan(peaks[1] * 0.5);
});

test('super speed adds speed the way the ball is moving, and is kept while still', () => {
  const r = holding('superSpeed');
  expect(r.use('superSpeed')).toBe(false);
  expect(r.count('superSpeed')).toBe(1);
  r.world.jump(45, -1);
  go(r, 200);
  const before = r.world.velocity;
  expect(r.use('superSpeed')).toBe(true);
  const after = r.world.velocity;
  expect(Math.hypot(after.x, after.y)).toBeGreaterThan(Math.hypot(before.x, before.y) + 5);
  expect(Math.atan2(after.y, after.x)).toBeCloseTo(Math.atan2(before.y, before.x), 5);
});
