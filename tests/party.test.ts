import { expect, test } from 'vitest';
import { ALL_LEVELS } from '../src/levels';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import type { GoalLevel } from '../src/sim/levelRun';
import { MAX_PLAYERS, PartyRun, ROUNDS, startWidth, TURN_SECONDS } from '../src/sim/party';
import { SURFACES } from '../src/sim/surface';

const flat: GoalLevel = {
  ground: [{ x: -60, y: 0 }, { x: 60, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10,
  seconds: 10, coins: [], star: { x: 50, y: 0.5 }, powerups: [],
};
const party = (mode: 'together' | 'turns', n = 2, level = flat) => new PartyRun(level, SURFACES.grass, mode, Array.from({ length: n }, (_, i) => ({ id: i + 1 })));
const go = (p: PartyRun, seconds: number) => { for (let t = 0; t < seconds; t += STEP) p.step(); };
const at = (p: PartyRun, id: number) => p.players.find((s) => s.id === id)!.run.world;

test('a ball that hits another one pushes it and bounces back', () => {
  const p = party('together');
  go(p, 0.5);
  const start = at(p, 2).position.x;
  p.jump(1, 5, 1);
  go(p, 0.4);
  expect(at(p, 2).position.x).toBeGreaterThan(start + 1);
  expect(at(p, 1).velocity.x).toBeLessThan(at(p, 2).velocity.x);
  expect(at(p, 2).jumps).toBe(0);
  go(p, 5);
  expect(at(p, 2).position.x - at(p, 1).position.x).toBeGreaterThanOrEqual(BALL_RADIUS * 2 - 0.05);
  expect(at(p, 2).settled).toBe(true);
});

test('balls never sink into each other or the ground at the start, on any level', () => {
  for (const { level } of ALL_LEVELS) {
    const p = party('together', MAX_PLAYERS, level);
    const before = p.players.map((s) => s.run.world.position);
    go(p, 1);
    p.players.forEach((s, i) => {
      expect(Math.abs(s.run.world.position.x - before[i].x)).toBeLessThan(0.05);
      expect(Math.abs(s.run.world.position.y - before[i].y)).toBeLessThan(0.05);
    });
    const flatFrom = level.ground.filter((g) => g.y === 0).map((g) => g.x);
    expect(level.spawn.x + startWidth).toBeLessThan(Math.max(...flatFrom));
  }
});

test('a coin goes to the first ball only', () => {
  const p = party('together', 2, { ...flat, coins: [{ x: 0, y: 0.6 }] });
  go(p, 0.3);
  p.jump(1, 5, 1);
  p.jump(2, 5, -1);
  go(p, 1);
  expect(p.players.map((s) => s.run.taken.size).reduce((a, b) => a + b)).toBe(1);
  expect(p.coins.size).toBe(1);
});

test('two balls can break the same building', () => {
  const p = party('together', 2, { ...flat, blocks: [{ x: 6, y: 0.5 }, { x: 6, y: 1.5 }, { x: 7, y: 0.5 }] });
  go(p, 0.3);
  p.jump(1, 25, 1);
  p.jump(2, 12, 1);
  go(p, 4);
  expect(at(p, 1).blocks.length).toBeLessThan(3);
  expect(at(p, 1).blocks).toEqual(at(p, 2).blocks);
});

test('together: anyone jumps at any time, and the level ends with the clock', () => {
  const p = party('together');
  go(p, 0.5);
  expect([p.jump(1, 60, 1), p.jump(2, 60, 1), p.jump(1, 60, 1)]).toEqual([true, true, false]);
  go(p, 10);
  expect(p.over).toBe(true);
  expect(p.results().map((r) => [r.won, r.score])).toEqual([[false, 0], [false, 0]]);
});

test('turns: only the player whose turn it is can jump, then it passes on', () => {
  const p = party('turns', 3);
  go(p, 0.5);
  expect(p.turnOf).toBe(1);
  expect(p.jump(2, 60, 1)).toBe(false);
  expect(p.jump(1, 60, 1)).toBe(true);
  expect(p.jump(1, 60, 1)).toBe(false);
  go(p, 0.4);
  expect(p.turnOf).toBe(1);
  go(p, 8);
  expect(p.turnOf).toBe(2);
});

test('turns: waiting too long passes the turn, and every player gets the same number', () => {
  const p = party('turns', 2);
  go(p, TURN_SECONDS + 0.5);
  expect(p.turnOf).toBe(2);
  go(p, (TURN_SECONDS + 0.1) * (ROUNDS * 2 - 1));
  expect([p.over, p.turnsLeft(1), p.turnsLeft(2)]).toEqual([true, 0, 0]);
});

test('turns: when the current player leaves, the next one goes', () => {
  const p = party('turns', 3);
  go(p, 0.5);
  p.remove(1);
  expect(p.turnOf).toBe(2);
  p.remove(2);
  p.remove(3);
  expect(p.over).toBe(true);
});

test('the star ends it for one player while the others play on', () => {
  const p = party('together', 2, { ...flat, star: { x: 6, y: 0.5 }, coins: [{ x: 3, y: 0.5 }] });
  go(p, 0.3);
  p.jump(2, 15, 1);
  go(p, 4);
  expect(p.over).toBe(false);
  expect(p.players.map((s) => [s.run.status, s.out])).toEqual([['playing', false], ['won', true]]);
  expect(p.jump(2, 50, 1)).toBe(false);
  expect(p.jump(1, 50, 1)).toBe(true);
  go(p, 10);
  expect(p.results()[0]).toMatchObject({ id: 2, won: true, coins: 1, jumps: 1, score: 75 });
  expect(p.over).toBe(true);
});

test('turns: the level ends once everyone reached the star', () => {
  const p = party('turns', 1, { ...flat, star: { x: 6, y: 0.5 } });
  go(p, 0.5);
  p.jump(1, 15, 1);
  go(p, 4);
  expect(p.over).toBe(true);
});
