import { expect, test } from 'vitest';
import { testHill, type Level } from '../src/levels/testHill';
import { BALL_RADIUS, BASE_JUMP_SPEED, STEP } from '../src/sim/constants';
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

test('preview matches the real flight from anywhere on the hill', () => {
  const misses: string[] = [];
  for (let x = -9; x <= 53; x += 0.7) {
    if (x > 32.5 && x < 39.5) continue; // the gap
    const start = new BallWorld({ ...testHill, spawn: { x, y: 12 } });
    run(start, 5000);
    const spawn = start.position;
    for (const dir of [1, -1] as const) {
      for (let angle = 10; angle <= 85; angle += 15) {
        const w = new BallWorld({ ...testHill, spawn });
        run(w, 400);
        const path = w.predict(angle, dir);
        w.jump(angle, dir);
        for (const p of path.slice(1)) {
          w.advance(MS);
          if (Math.hypot(w.position.x - p.x, w.position.y - p.y) > 0.02) {
            misses.push(`x=${x.toFixed(1)} angle=${angle} dir=${dir}`);
            break;
          }
        }
      }
    }
  }
  expect(misses).toEqual([]);
});

test('preview matches while the ball is rolling', () => {
  const w = settled(testHill);
  w.jump(30, 1);
  for (let i = 0; i < 300 && !w.settled; i++) w.advance(MS);
  expect(w.settled).toBe(true);
  expect(Math.hypot(w.velocity.x, w.velocity.y)).toBeGreaterThan(0.5);
  const path = w.predict(50, 1);
  w.jump(50, 1);
  for (const p of path.slice(1)) {
    w.advance(MS);
    expect(Math.hypot(w.position.x - p.x, w.position.y - p.y)).toBeLessThan(0.02);
  }
});

test('preview shows a full flight when leaning on a steep face', () => {
  const w = new BallWorld({ ...testHill, spawn: { x: 15.7, y: 2.4 } });
  run(w, 2500);
  const path = w.predict(60, 1);
  expect(path.length).toBeGreaterThan(15);
  expect(Math.max(...path.map((p) => p.y)) - w.position.y).toBeGreaterThan(1.5);
});

test('predicting does not change the ball', () => {
  const w = settled(testHill);
  const before = [w.position, w.velocity, w.jumps, w.resting];
  w.predict(45, 1);
  expect([w.position, w.velocity, w.jumps, w.resting]).toEqual(before);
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
