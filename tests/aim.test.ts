import { expect, test } from 'vitest';
import { aimAngle, jumpVelocity } from '../src/sim/aim';
import { SWING_MS } from '../src/sim/constants';

test('aim swings flat, up, and back', () => {
  expect(aimAngle(0)).toBe(0);
  expect(aimAngle(SWING_MS / 2)).toBeCloseTo(45);
  expect(aimAngle(SWING_MS)).toBeCloseTo(90);
  expect(aimAngle(SWING_MS * 1.5)).toBeCloseTo(45);
  expect(aimAngle(SWING_MS * 2)).toBeCloseTo(0);
});

test('a very long hold stays in range', () => {
  for (const ms of [1e5, 1e7 + 333, 1e9 + 7]) {
    expect(aimAngle(ms)).toBeGreaterThanOrEqual(0);
    expect(aimAngle(ms)).toBeLessThanOrEqual(90);
  }
});

test('power is the same at every angle', () => {
  for (const a of [0, 30, 60, 90]) {
    const v = jumpVelocity(a, 1, 14);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(14);
  }
  expect(jumpVelocity(30, -1, 14).x).toBeCloseTo(-jumpVelocity(30, 1, 14).x);
});
