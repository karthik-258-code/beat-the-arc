import { expect, test } from 'vitest';
import { Progress } from '../src/sim/progress';

const memory = (start: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(start));
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const open = (p: Progress) => [0, 1, 2, 3].map((level) => p.isOpen(level));

test('one star on a level opens only the next one', () => {
  const p = new Progress(memory(), 3);
  expect(open(p)).toEqual([true, false, false, false]);
  p.win(0, 'hard');
  expect([open(p), p.farthest]).toEqual([[true, true, false, false], 1]);
});

test('each difficulty gives one star, once', () => {
  const p = new Progress(memory(), 3);
  p.win(1, 'easy');
  p.win(1, 'easy');
  expect(p.stars(1)).toBe(1);
  p.win(1, 'medium');
  p.win(1, 'hard');
  expect([p.stars(1), p.stars(0), p.total, p.has(1, 'hard'), p.has(0, 'hard')]).toEqual([3, 0, 3, true, false]);
});

test('stars are still there on the next visit', () => {
  const store = memory();
  new Progress(store, 3).win(0, 'medium');
  expect(new Progress(store, 3).has(0, 'medium')).toBe(true);
});

test('levels opened before there were stars stay open', () => {
  expect(open(new Progress(memory({ 'ball-game.unlocked.v1': '2' }), 3))).toEqual([true, true, false, false]);
});

test('broken storage starts with no stars', () => {
  for (const saved of ['nope', '{}', 'null', '[1]']) {
    const p = new Progress(memory({ 'ball-game.stars.v1': saved, 'ball-game.unlocked.v1': 'x' }), 3);
    expect([p.total, p.farthest]).toEqual([0, 0]);
  }
});
