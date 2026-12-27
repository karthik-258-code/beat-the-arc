import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { AutoPlayer } from '../src/sim/autoPlayer';
import { STEP } from '../src/sim/constants';
import { LevelRun } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';

const MS = STEP * 1000;
const cases = LEVELS.flatMap((level, i) =>
  (['grass', 'canyon', 'ice'] as const).map((place) => ({ level, number: i + 1, place })),
);

// An automatic player with no upgrades and no powerups.
test.each(cases)('level $number can be finished in time with the base ball: $place', ({ level, place }) => {
  const run = new LevelRun(level, SURFACES[place]);
  const player = new AutoPlayer(run, SURFACES[place]);
  const tried: string[] = [];
  while (run.status === 'playing') {
    run.advance(MS);
    if (!player.ready) continue;
    const thinking = player.think();
    let step = thinking.next();
    while (!step.done) step = thinking.next();
    const { angle, dir } = step.value;
    tried.push(`${run.world.position.x.toFixed(1)}@${angle * dir}`);
    run.world.jump(angle, dir);
  }
  expect(run.status, tried.join(' ')).toBe('won');
  expect(run.secondsLeft, tried.join(' ')).toBeGreaterThan(8);
});
