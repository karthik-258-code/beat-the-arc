import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import proRuns from '../src/levels/proRuns.json';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { GHOSTS_KEY, Ghosts, ghostAt, PRO } from '../src/sim/ghosts';
import { LevelRun, STAR_RADIUS, TRACK_STEPS } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';

const memory = (start?: string) => {
  let value = start ?? null;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v), removeItem: () => void (value = null) };
};
const run = (score: number, jumps = 5, seconds = 20) => ({ score, jumps, seconds, track: [0, 0, 1, 1] });
const pros = [run(400), run(500), run(600)];

test('the computer sets the first run to beat, and a better run takes its place', () => {
  const store = memory();
  const ghosts = new Ghosts(store, pros);
  expect(ghosts.best(0, 'easy')).toMatchObject({ name: PRO, score: 400 });
  expect(ghosts.offer(0, 'easy', run(375))).toBe(false);
  expect(ghosts.offer(0, 'easy', run(425))).toBe(true);
  expect(new Ghosts(store, pros).best(0, 'easy')).toMatchObject({ name: '', score: 425 });
  expect(ghosts.best(0, 'hard').score).toBe(400);
  expect(ghosts.best(1, 'easy').score).toBe(500);
});

test('equal scores go to fewer jumps, then less time, as on the board', () => {
  const ghosts = new Ghosts(memory(), pros);
  expect(ghosts.offer(0, 'easy', run(400, 5, 20))).toBe(false);
  expect(ghosts.offer(0, 'easy', run(400, 5, 19))).toBe(true);
  expect(ghosts.offer(0, 'easy', run(400, 4, 30))).toBe(true);
});

test('initials go on a new best run only, never on the computer or on someone else', () => {
  const ghosts = new Ghosts(memory(), pros);
  ghosts.sign(0, 'easy', 'AAA');
  expect(ghosts.best(0, 'easy').name).toBe(PRO);
  ghosts.offer(0, 'easy', run(500));
  ghosts.sign(0, 'easy', 'AAA');
  ghosts.sign(0, 'easy', 'BBB');
  expect(ghosts.best(0, 'easy').name).toBe('AAA');
});

test('clearing brings the computer back, and damaged runs are dropped', () => {
  const store = memory();
  const ghosts = new Ghosts(store, pros);
  ghosts.offer(0, 'easy', run(500));
  ghosts.clear();
  expect(ghosts.best(0, 'easy').name).toBe(PRO);
  const bad = [{ ...run(900), track: [1] }, { ...run(900), track: [1, 'x'] }, { ...run(900), name: '<b>' }, null];
  for (const ghost of bad.map((g) => g && { name: 'AAA', ...g })) {
    expect(new Ghosts(memory(JSON.stringify({ '1-easy': ghost })), pros).best(0, 'easy').score).toBe(400);
  }
  expect(new Ghosts(memory('nope'), pros).best(0, 'easy').score).toBe(400);
  expect(GHOSTS_KEY).not.toBe('ball-game.scores.v2');
});

test('a ghost moves smoothly, does not glide back after a fall, and leaves at the star', () => {
  const gap = TRACK_STEPS * STEP;
  const ghost = { score: 0, jumps: 1, seconds: gap * 3, track: [0, 0, 1, 2, 9, 9, 9, 10] };
  expect(ghostAt(ghost, gap / 2)).toEqual({ x: 0.5, y: 1 });
  expect(ghostAt(ghost, gap * 1.9)).toEqual({ x: 1, y: 2 });
  expect(ghostAt(ghost, gap * 3)).toBeNull();
});

test('a run records where the ball really was', () => {
  const level = LEVELS[0];
  const live = new LevelRun(level, SURFACES.grass);
  const seen: number[] = [];
  for (let i = 0; i < 240; i++) {
    if (i === 60) live.world.jump(50, 1);
    live.advance(STEP * 1000);
    seen.push(live.world.position.x);
  }
  const record = { score: 0, jumps: 1, seconds: 60, track: live.track };
  for (let i = 0; i < 230; i += 7) expect(Math.abs(ghostAt(record, i * STEP)!.x - seen[i])).toBeLessThan(0.15);
});

test.each(LEVELS.map((level, i) => [i + 1, level] as const))('the computer run fits level %i', (n, level) => {
  const pro = proRuns[n - 1];
  expect([pro.track[0], pro.track[1]]).toEqual([expect.closeTo(level.spawn.x, 0), expect.closeTo(level.spawn.y, 0)]);
  const [x, y] = pro.track.slice(-2);
  expect(Math.hypot(x - level.star.x, y - level.star.y)).toBeLessThan(BALL_RADIUS + STAR_RADIUS + 0.02);
  expect(pro.track.length / 2).toBeCloseTo((pro.seconds / STEP) / TRACK_STEPS, -1);
  expect(pro.score).toBeGreaterThan(0);
  expect(pro.score).toBeLessThan(level.coins.length * 100 * 0.8);
});
