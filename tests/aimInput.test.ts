import { expect, test } from 'vitest';
import { AimInput } from '../src/sim/aimInput';

const ground = { settled: true, canJump: true };
const bouncing = { settled: false, canJump: true };
const air = { settled: false, canJump: false };

test('press then release gives one jump', () => {
  const a = new AimInput();
  a.press('pointer', 1);
  a.update(0, ground);
  expect(a.release('pointer', 450)?.angleDeg).toBeCloseTo(45);
  expect(a.release('pointer', 500)).toBeNull();
});

test('first input owns the aim', () => {
  const a = new AimInput();
  a.press('pointer', 1);
  a.update(0, ground);
  a.press('key', -1);
  expect(a.release('key', 200)).toBeNull();
  expect(a.release('pointer', 450)).toMatchObject({ dir: 1 });
});

test('cancel fires nothing', () => {
  const a = new AimInput();
  a.press('key', 1);
  a.update(0, ground);
  a.cancel();
  a.update(50, ground);
  expect(a.current(100)).toBeNull();
  expect(a.release('key', 450)).toBeNull();
});

test('a press in the air waits, then swings from flat once the ball settles', () => {
  const a = new AimInput();
  a.press('key', 1);
  a.update(0, air);
  a.update(300, bouncing);
  expect(a.waiting).toBe(true);
  expect(a.current(300)).toBeNull();
  a.update(1000, ground);
  expect(a.waiting).toBe(false);
  expect(a.release('key', 1450)?.angleDeg).toBeCloseTo(45);
});

test('releasing before the ball settles does not jump', () => {
  const a = new AimInput();
  a.press('key', 1);
  a.update(0, air);
  expect(a.release('key', 200)).toBeNull();
  a.update(300, ground);
  expect(a.current(400)).toBeNull();
});

test('losing the ground while aiming goes back to waiting', () => {
  const a = new AimInput();
  a.press('key', 1);
  a.update(0, ground);
  a.update(200, bouncing);
  expect(a.current(200)).not.toBeNull();
  a.update(400, air);
  expect(a.current(400)).toBeNull();
  expect(a.waiting).toBe(true);
});
