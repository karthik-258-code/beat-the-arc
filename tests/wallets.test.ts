import { expect, test } from 'vitest';
import { Wallets } from '../src/sim/wallets';

const memory = (start: string | null = null) => {
  let value = start;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v), removeItem: () => void (value = null) };
};

test('coins and upgrades are still there after coming back', () => {
  const store = memory();
  const ann = new Wallets(store).open('Ann');
  ann.finishLevel({ won: true, coins: 12, jumps: 3 });
  ann.buy('power');
  ann.pay(3);
  const back = new Wallets(store).open('ann');
  expect([back.coins, back.upgrades.power, back.owed]).toEqual([7, 1, 2]);
});

test('each player has their own wallet', () => {
  const wallets = new Wallets(memory());
  wallets.open('Ann').finishLevel({ won: true, coins: 5, jumps: 1 });
  const ben = wallets.open('Ben');
  expect(ben.coins).toBe(0);
  ben.finishLevel({ won: true, coins: 2, jumps: 1 });
  expect([wallets.open('Ann').coins, wallets.open('Ben').coins]).toEqual([5, 2]);
});

test('a name that is also a word in JavaScript is fine', () => {
  const wallets = new Wallets(memory());
  wallets.open('__proto__').finishLevel({ won: true, coins: 5, jumps: 1 });
  expect([wallets.open('__proto__').coins, wallets.open('toString').coins]).toEqual([5, 0]);
});

test('damaged wallets start empty', () => {
  for (const saved of ['nope', '[]', 'null', '{"@ann":{"coins":"9","owed":-2,"upgrades":{"power":7.5}}}', '{"@ann":3}']) {
    const p = new Wallets(memory(saved)).open('Ann');
    expect([p.coins, p.owed, p.upgrades.power], saved).toEqual([0, 0, 0]);
  }
});
