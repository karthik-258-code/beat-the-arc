import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { Owned } from '../src/sim/owned';
import { Player } from '../src/sim/player';
import { BALLS } from '../src/theme/balls';
import { PLACES } from '../src/theme/places';

const memory = (start?: string) => {
  let value = start ?? null;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v), removeItem: () => void (value = null) };
};

test('the first ball and stage are free, and bought ones stay bought', () => {
  const store = memory();
  const owned = new Owned(store);
  expect([owned.has(BALLS[0]), owned.has(PLACES[0]), owned.has(BALLS[1])]).toEqual([true, true, false]);
  owned.add(BALLS[1].id);
  expect(new Owned(store).has(BALLS[1])).toBe(true);
});

test('the next player starts with the free ones', () => {
  const store = memory();
  const owned = new Owned(store);
  owned.add(BALLS[1].id);
  owned.clear();
  expect([owned.has(BALLS[0]), owned.has(BALLS[1]), new Owned(store).has(BALLS[1])]).toEqual([true, false, false]);
});

test('broken storage starts with the free ones', () => {
  for (const saved of ['nope', '{}', 'null', '[1]']) expect(new Owned(memory(saved)).has(BALLS[1])).toBe(false);
});

test('the last ball is the golden one and costs the most', () => {
  expect(BALLS.at(-1)!.id).toBe('gold');
  expect(Math.max(...BALLS.map((b) => b.price))).toBe(BALLS.at(-1)!.price);
});

test('prices are affordable: one good level buys any single thing but the golden ball', () => {
  const most = Math.min(...LEVELS.map((l) => l.coins.length));
  for (const item of [...BALLS.slice(0, -1), ...PLACES]) expect(item.price, item.name).toBeLessThanOrEqual(most * 0.75);
  expect(BALLS.at(-1)!.price).toBeLessThanOrEqual(most * 1.5);
});

test('balls and stages use coins but never lower a score', () => {
  const p = new Player();
  p.finishLevel({ won: true, coins: 6, jumps: 0 });
  expect(p.pay(7)).toBe(false);
  expect(p.pay(4)).toBe(true);
  expect([p.coins, p.owed]).toEqual([2, 0]);
  expect(p.finishLevel({ won: true, coins: 6, jumps: 0 })).toBe(600);
});
