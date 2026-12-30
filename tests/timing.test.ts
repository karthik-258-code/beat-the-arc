import { expect, test } from 'vitest';
import { AimInput } from '../src/sim/aimInput';
import { BALL_RADIUS, STEP, SWING_MS } from '../src/sim/constants';
import { LevelRun, type GoalLevel } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';
import { ballKnowledge, knowledgeText, MAX_OFF_MS, rateRelease, timingSummary, timingText } from '../src/sim/timing';

const level: GoalLevel = {
  ground: [{ x: -50, y: 0 }, { x: 50, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10,
  seconds: 60, coins: [], star: { x: 40, y: 0.5 }, powerups: [],
};
/** One coin at the top of a 60 degree jump. */
function setup() {
  const plain = new LevelRun(level, SURFACES.grass);
  const top = plain.world.predict(60, 1).reduce((a, b) => (b.y > a.y ? b : a));
  const run = new LevelRun({ ...level, coins: [top] }, SURFACES.grass);
  for (let i = 0; i < 30; i++) run.advance(STEP * 1000);
  return run;
}
function rate(angle: number, rising: boolean, run = setup(), during?: () => void) {
  const steps = rateRelease(run, angle, 1, rising);
  let step = steps.next();
  during?.();
  while (!step.done) step = steps.next();
  return step.value;
}

test('a release that collects something is on target', () => {
  expect(rate(60, true)).toBe(0);
});

test('too low is early while the line rises and late while it falls', () => {
  const early = rate(50, true)!;
  expect(early).toBeLessThan(0);
  expect(early).toBeGreaterThan(-10 * (SWING_MS / 90));
  expect(rate(50, false)).toBeCloseTo(-early);
  expect(rate(78, true)).toBeGreaterThan(0);
  expect(rate(78, false)).toBeLessThan(0);
});

test('the answer is the nearest release that works', () => {
  const off = -rate(50, true)!;
  const degrees = off / (SWING_MS / 90);
  const run = setup();
  const works = (angle: number) => run.collector()(run.world.predict(angle, 1));
  expect(works(50 + degrees)).toBe(true);
  expect(works(50 + degrees - 0.5)).toBe(false);
});

test('nothing in reach is not rated', () => {
  expect(rate(60, true, new LevelRun(level, SURFACES.grass))).toBeNull();
  expect(rate(60 - MAX_OFF_MS / (SWING_MS / 90) - 12, true)).toBeNull();
});

test('the jump going on meanwhile does not change the answer', () => {
  const quiet = rate(50, true);
  const run = setup();
  expect(rate(50, true, run, () => {
    run.world.jump(50, 1);
    run.taken.add(0);
    for (let i = 0; i < 40; i++) run.advance(STEP * 1000);
  })).toBeCloseTo(quiet!, 5);
});

test('the line is known to rise and fall', () => {
  const aim = new AimInput();
  aim.press('key', 1);
  aim.update(0, { settled: true, canJump: true });
  expect([100, SWING_MS - 1, SWING_MS + 1, SWING_MS * 2 + 1].map((t) => aim.rising(t))).toEqual([true, true, false, true]);
});

test('timing in words', () => {
  expect([0, -84, 126, -2].map(timingText)).toEqual(['Perfect jump', '0.08 s early', '0.13 s late', '0.01 s early']);
  expect(timingSummary([])).toBe('');
  expect(timingSummary([0, 0])).toBe('2 of 2 jumps were perfect');
  expect(timingSummary([0, -100, -60])).toBe('1 of 3 jumps were perfect. Misses were off by 0.08 s, mostly early');
  expect(timingSummary([100, -100])).toBe('0 of 2 jumps were perfect. Misses were off by 0.10 s');
});

test('ball knowledge as a percentage', () => {
  expect(ballKnowledge([])).toBeNull();
  expect(ballKnowledge([0, 0])).toBe(100);
  expect(ballKnowledge([0, -100, -60])).toBe(82);
  expect(ballKnowledge([150])).toBe(50);
  expect(ballKnowledge([-300])).toBe(0);
});

test('ball knowledge in words', () => {
  expect(knowledgeText(null)).toBe('');
  expect(knowledgeText(100)).toBe('Ball knowledge: 100%. OK, you know ball.');
  expect(knowledgeText(80)).toBe('Ball knowledge: 80%. OK, you know ball.');
  expect(knowledgeText(79)).toBe('Ball knowledge: 79%. You kind of know ball.');
  expect(knowledgeText(50)).toBe('Ball knowledge: 50%. You kind of know ball.');
  expect(knowledgeText(49)).toBe("Ball knowledge: 49%. You don't know ball.");
  expect(knowledgeText(0)).toBe("Ball knowledge: 0%. You don't know ball.");
});
