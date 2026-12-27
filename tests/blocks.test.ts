import { expect, test } from 'vitest';
import type { Level } from '../src/levels/testHill';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { BallWorld } from '../src/sim/world';

const MS = STEP * 1000;
const run = (w: BallWorld, ms: number) => {
  for (let t = 0; t < ms; t += MS) w.advance(MS);
};
const tower: Level = {
  ground: [{ x: -50, y: 0 }, { x: 50, y: 0 }],
  spawn: { x: 0, y: BALL_RADIUS },
  killY: -10,
  blocks: [{ x: 4, y: 0.5 }, { x: 4, y: 1.5 }, { x: 4, y: 2.5 }],
};

test('a building stands still until it is hit', () => {
  const w = new BallWorld(tower);
  run(w, 3000);
  expect(w.blocks).toHaveLength(3);
  w.blocks.forEach((b, i) => {
    expect(Math.abs(b.x - 4)).toBeLessThan(0.02);
    expect(Math.abs(b.y - (0.5 + i))).toBeLessThan(0.05);
  });
});

test('a fast ball smashes through and keeps going, a little slower', () => {
  const w = new BallWorld(tower);
  run(w, 500);
  w.jump(20, 1);
  const before = w.velocity.x;
  for (let i = 0; i < 60 && w.blocks.length === 3; i++) w.advance(MS);
  expect(w.blocks.length).toBeLessThan(3);
  expect(w.velocity.x).toBeGreaterThan(before * 0.6);
  expect(w.velocity.x).toBeLessThan(before);
  expect(w.takeSmashed().length).toBeGreaterThan(0);
  expect(w.takeSmashed()).toEqual([]);
  run(w, 500);
  expect(w.position.x).toBeGreaterThan(5);
});

test('a slow ball does not smash', () => {
  // Rolls gently down a ramp into the block.
  const w = new BallWorld({
    ground: [{ x: -50, y: 0 }, { x: 0, y: 0 }, { x: 0.6, y: -0.5 }, { x: 50, y: -0.5 }],
    spawn: { x: 0.2, y: 0.5 },
    killY: -10,
    blocks: [{ x: 2.5, y: 0 }],
  });
  run(w, 3000);
  expect(w.blocks).toHaveLength(1);
});

test('smashing a block does not allow a jump in the air', () => {
  const w = new BallWorld(tower);
  run(w, 500);
  w.jump(35, 1);
  for (let i = 0; i < 60 && w.blocks.length === 3; i++) w.advance(MS);
  expect(w.position.y).toBeGreaterThan(1);
  expect(w.canJump()).toBe(false);
});

test('the preview stops at a building, where the real ball hits it', () => {
  const w = new BallWorld(tower);
  run(w, 500);
  const path = w.predict(30, 1);
  const end = path.at(-1)!;
  expect(end.x).toBeGreaterThan(2.9);
  expect(end.x).toBeLessThan(3.6);
  w.jump(30, 1);
  for (const p of path.slice(1, -1)) {
    w.advance(MS);
    expect(Math.hypot(w.position.x - p.x, w.position.y - p.y)).toBeLessThan(0.02);
  }
});

test('a ball standing on a block falls when the block is gone', () => {
  const w = new BallWorld({ ...tower, spawn: { x: 4, y: 3 + BALL_RADIUS } });
  run(w, 1000);
  expect(w.canJump()).toBe(true);
  expect(w.resting).toBe(false);
});
