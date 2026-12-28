import { expect, test } from 'vitest';
import { ALL_LEVELS } from '../src/levels';
import { Owned } from '../src/sim/owned';
import { Player } from '../src/sim/player';
import { BALLS } from '../src/theme/balls';
import { PLACES } from '../src/theme/places';

const memory = (start: Record<string, string> = {}) => {
  const values = new Map(Object.entries(start));
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k) };
};
const ownedBy = (store: ReturnType<typeof memory>, name: string) => {
  const owned = new Owned(store);
  owned.open(name);
  return owned;
};

test('the first ball and stage are free, and bought ones stay bought', () => {
  const store = memory();
  const owned = ownedBy(store, 'Ann');
  expect([owned.has(BALLS[0]), owned.has(PLACES[0]), owned.has(BALLS[1])]).toEqual([true, true, false]);
  owned.add(BALLS[1].id);
  expect(ownedBy(store, 'ANN').has(BALLS[1])).toBe(true);
});

test('each player has their own', () => {
  const store = memory();
  const owned = ownedBy(store, 'Ann');
  owned.add(BALLS[1].id);
  owned.open('Ben');
  expect(owned.has(BALLS[1])).toBe(false);
  owned.open('');
  expect(owned.has(BALLS[1])).toBe(false);
  owned.open('Ann');
  expect(owned.has(BALLS[1])).toBe(true);
});

test('things bought before players had their own go to the first one back', () => {
  const store = memory({ 'ball-game.owned.v1': JSON.stringify([BALLS[1].id]) });
  expect(ownedBy(store, 'Ann').has(BALLS[1])).toBe(true);
  expect(ownedBy(store, 'Ben').has(BALLS[1])).toBe(false);
  expect(ownedBy(store, 'Ann').has(BALLS[1])).toBe(true);
});

test('broken storage starts with the free ones', () => {
  for (const saved of ['nope', '[]', 'null', '{"@ann":5}']) expect(ownedBy(memory({ 'ball-game.owned.v2': saved }), 'Ann').has(BALLS[1])).toBe(false);
});

test('the last ball is the golden one and costs the most', () => {
  expect(BALLS.at(-1)!.id).toBe('gold');
  expect(Math.max(...BALLS.map((b) => b.price))).toBe(BALLS.at(-1)!.price);
});

test('prices are affordable: one good level buys any single thing but the golden ball', () => {
  const most = Math.min(...ALL_LEVELS.map(({ level }) => level.coins.length));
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
