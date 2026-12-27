import { expect, test } from 'vitest';
import { Tutorial } from '../src/sim/tutorial';

test('teaches hold, release, then cancel', () => {
  const t = new Tutorial();
  expect(t.step).toBe('hold');
  t.on('aim');
  expect(t.step).toBe('release');
  t.on('jump');
  expect(t.step).toBe('cancel');
  t.on('aim');
  t.on('cancel');
  expect(t.step).toBe('done');
});

test('cancelling early goes back to holding, and jumping does not skip the cancel lesson', () => {
  const t = new Tutorial();
  t.on('aim');
  t.on('cancel');
  expect(t.step).toBe('hold');
  t.on('aim');
  t.on('jump');
  t.on('aim');
  t.on('jump');
  expect(t.step).toBe('cancel');
});
