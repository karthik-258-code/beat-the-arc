import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { Player } from '../src/sim/player';
import { SURFACES } from '../src/sim/surface';
import { applyUpgrades, NO_UPGRADES } from '../src/sim/upgrades';
import { BallWorld } from '../src/sim/world';

const flat = { ground: [{ x: -200, y: 0 }, { x: 200, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10 };

test('every level lasts one minute', () => {
  expect(LEVELS.map((l) => l.seconds)).toEqual([60, 60, 60]);
});

test('each win is scored alone, and its coins go into the wallet', () => {
  const p = new Player();
  expect(p.finishLevel({ won: true, coins: 6, jumps: 4 })).toBe(500);
  expect(p.finishLevel({ won: true, coins: 5, jumps: 2 })).toBe(450);
  expect(p.coins).toBe(11);
});

test('upgrades come off the next winning score, once', () => {
  const p = new Player();
  p.finishLevel({ won: true, coins: 6, jumps: 0 });
  expect(p.buy('power')).toBe(true);
  expect([p.coins, p.upgrades.power, p.owed]).toEqual([4, 1, 2]);
  // Losing on purpose must not wipe out what is owed.
  expect(p.finishLevel({ won: false, coins: 0, jumps: 3 })).toBe(0);
  expect(p.owed).toBe(2);
  expect(p.finishLevel({ won: true, coins: 6, jumps: 0 })).toBe(400);
  expect(p.owed).toBe(0);
  expect(p.coins).toBe(10);
  expect(p.finishLevel({ won: true, coins: 6, jumps: 0 })).toBe(600);
});

test('cannot buy without enough coins or past the last step', () => {
  const p = new Player();
  expect(p.buy('grip')).toBe(false);
  p.finishLevel({ won: true, coins: 20, jumps: 0 });
  expect([p.buy('grip'), p.buy('grip'), p.buy('grip'), p.buy('grip')]).toEqual([true, true, true, false]);
  expect(p.coins).toBe(20 - 2 - 3 - 4);
  expect(p.price('grip')).toBeNull();
});

test('a new player starts clean', () => {
  const p = new Player();
  p.finishLevel({ won: true, coins: 9, jumps: 1 });
  p.buy('power');
  const fresh = new Player();
  expect([fresh.coins, fresh.owed, fresh.fresh, fresh.upgrades]).toEqual([0, 0, true, NO_UPGRADES]);
  expect(p.fresh).toBe(false);
});

test('each upgrade does its job', () => {
  const reach = (levels: Partial<typeof NO_UPGRADES>) => {
    const { surface, ball } = applyUpgrades({ ...NO_UPGRADES, ...levels }, SURFACES.grass);
    const w = new BallWorld(flat, surface, ball);
    for (let i = 0; i < 40; i++) w.advance(STEP * 1000);
    return w.predict(45, 1).at(-1)!.x;
  };
  expect(reach({ power: 3 })).toBeGreaterThan(reach({}) * 1.2);
  expect(reach({ weight: 3 })).toBeLessThan(reach({}));
  const base = applyUpgrades(NO_UPGRADES, SURFACES.ice);
  const max = applyUpgrades({ power: 3, weight: 3, bounce: 3, grip: 3 }, SURFACES.ice);
  expect(base.surface).toEqual(SURFACES.ice);
  expect(max.ball.smashSpeed).toBeLessThan(base.ball.smashSpeed);
  expect(max.surface.bounce).toBeGreaterThan(base.surface.bounce);
  expect(max.surface.bounce).toBeLessThan(0.9);
  expect(max.surface.holdSlopeDeg).toBeGreaterThan(base.surface.holdSlopeDeg + 10);
  expect(max.surface.friction).toBeGreaterThan(base.surface.friction);
});
