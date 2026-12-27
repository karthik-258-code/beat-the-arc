import { expect, test } from 'vitest';
import { AimInput } from '../src/sim/aimInput';

test('press then release gives one jump', () => {
  const a = new AimInput();
  a.press('pointer', 1, 0, true);
  expect(a.release('pointer', 450)?.angleDeg).toBeCloseTo(45);
  expect(a.release('pointer', 500)).toBeNull();
});

test('first input owns the aim', () => {
  const a = new AimInput();
  a.press('pointer', 1, 0, true);
  a.press('key', -1, 100, true);
  expect(a.release('key', 200)).toBeNull();
  expect(a.release('pointer', 450)).toMatchObject({ dir: 1 });
});

test('cancel fires nothing', () => {
  const a = new AimInput();
  a.press('key', 1, 0, true);
  a.cancel();
  expect(a.current(100)).toBeNull();
  expect(a.release('key', 450)).toBeNull();
});

test('cannot start in the air', () => {
  const a = new AimInput();
  a.press('key', 1, 0, false);
  expect(a.release('key', 450)).toBeNull();
});
