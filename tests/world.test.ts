import { expect, test } from 'vitest';
import { testHill, type Level } from '../src/levels/testHill';
import { jumpVelocity } from '../src/sim/aim';
import { BALL_RADIUS, BASE_JUMP_SPEED, STEP } from '../src/sim/constants';
import { predictPath } from '../src/sim/preview';
import { BallWorld } from '../src/sim/world';

const MS = STEP * 1000;
const run = (w: BallWorld, ms: number) => {
  for (let t = 0; t < ms; t += MS) w.advance(MS);
};
const settled = (level: Level) => {
  const w = new BallWorld(level);
  run(w, 1000);
  expect(w.resting).toBe(true);
  return w;
};
const slope = (deg: number): Level => {
  const rise = Math.tan((deg * Math.PI) / 180);
  return {
    ground: [{ x: -40, y: -40 * rise }, { x: 40, y: 40 * rise }],
    spawn: { x: 0, y: BALL_RADIUS / Math.cos((deg * Math.PI) / 180) },
    killY: -100,
  };
};

test('preview matches the real flight', () => {
  for (let angle = 10; angle <= 85; angle += 5) {
    const w = settled(testHill);
    const path = predictPath(w.position, jumpVelocity(angle, 1, BASE_JUMP_SPEED), testHill.ground);
    expect(path.length).toBeGreaterThan(5);
    expect(w.jump(angle, 1)).toBe(true);
    // The last predicted point is the contact itself, where the real ball already reacts.
    for (const p of path.slice(0, -1)) {
      w.advance(MS);
      expect(Math.hypot(w.position.x - p.x, w.position.y - p.y)).toBeLessThan(0.02);
    }
  }
});

test('cannot jump in the air', () => {
  const w = settled(testHill);
  expect(w.jump(60, 1)).toBe(true);
  expect(w.jump(60, 1)).toBe(false);
  run(w, 300);
  expect(w.canJump()).toBe(false);
  expect(w.jump(45, 1)).toBe(false);
  expect(w.jumps).toBe(1);
});

test('a long frame is capped', () => {
  const w = settled(testHill);
  w.jump(45, 1);
  const x = w.position.x;
  w.advance(5000);
  expect(w.position.x - x).toBeLessThanOrEqual(BASE_JUMP_SPEED * STEP * 5);
  run(w, 3000);
  expect(w.position.y).toBeGreaterThan(0);
});

test('falling off returns the ball and keeps the jump count', () => {
  const ledge: Level = {
    ground: [{ x: -3, y: 0 }, { x: 3, y: 0 }],
    spawn: { x: 0, y: BALL_RADIUS },
    killY: -10,
  };
  const w = settled(ledge);
  const home = w.position;
  w.jump(45, 1);
  let lowest = 0;
  for (let i = 0; i < 300; i++) {
    w.advance(MS);
    lowest = Math.min(lowest, w.position.y);
  }
  expect(lowest).toBeLessThan(-8);
  expect(Math.hypot(w.position.x - home.x, w.position.y - home.y)).toBeLessThan(0.05);
  expect(w.jumps).toBe(1);
  expect(w.canJump()).toBe(true);
});

test('ball comes to rest after landing on flat ground', () => {
  const w = settled({ ground: [{ x: -99, y: 0 }, { x: 99, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10 });
  w.jump(45, 1);
  run(w, 1000 + 4000);
  expect(w.resting).toBe(true);
});

test('ball holds a gentle slope and rolls down a steep one', () => {
  const gentle = new BallWorld(slope(15));
  run(gentle, 3000);
  expect(gentle.resting).toBe(true);
  expect(Math.abs(gentle.position.x)).toBeLessThan(0.5);
  const steep = new BallWorld(slope(40));
  run(steep, 1500);
  expect(steep.resting).toBe(false);
  expect(steep.position.x).toBeLessThan(-2);
});
