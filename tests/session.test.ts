import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { Session } from '../src/sim/session';
import { SURFACES } from '../src/sim/surface';
import { applyUpgrades, NO_UPGRADES } from '../src/sim/upgrades';
import { BallWorld } from '../src/sim/world';

const flat = { ground: [{ x: -200, y: 0 }, { x: 200, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10 };

test('every level lasts one minute', () => {
  expect(LEVELS.map((l) => l.seconds)).toEqual([60, 60, 60]);
});

test('coins and jumps add up over the levels, and spending lowers the score', () => {
  const s = new Session(0);
  s.finishLevel({ coins: 6, jumps: 4, seconds: 20 });
  expect(s.score).toBe(500);
  expect(s.buy('power')).toBe(true);
  expect(s.upgrades.power).toBe(1);
  expect(s.coins).toBe(4);
  expect(s.score).toBe(300);
  s.next();
  expect(s.levelIndex).toBe(1);
  s.finishLevel({ coins: 5, jumps: 2, seconds: 30 });
  expect(s.coins).toBe(9);
  expect(s.jumps).toBe(6);
  expect(s.seconds).toBe(50);
});

test('cannot buy without enough coins or past the last step', () => {
  const s = new Session(0);
  expect(s.buy('grip')).toBe(false);
  s.finishLevel({ coins: 20, jumps: 0, seconds: 1 });
  expect([s.buy('grip'), s.buy('grip'), s.buy('grip'), s.buy('grip')]).toEqual([true, true, true, false]);
  expect(s.coins).toBe(20 - 2 - 3 - 4);
  expect(s.price('grip')).toBeNull();
});

test('a new run starts clean, and only a run from level 1 is ranked', () => {
  const s = new Session(0);
  s.finishLevel({ coins: 9, jumps: 1, seconds: 1 });
  s.buy('power');
  const fresh = new Session(0);
  expect([fresh.coins, fresh.jumps, fresh.upgrades, fresh.levelIndex]).toEqual([0, 0, NO_UPGRADES, 0]);
  expect(fresh.ranked).toBe(true);
  expect(new Session(1).ranked).toBe(false);
  expect(new Session(2).isLast).toBe(true);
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
