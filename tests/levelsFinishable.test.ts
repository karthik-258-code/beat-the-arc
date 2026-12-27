import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { STEP } from '../src/sim/constants';
import { LevelRun } from '../src/sim/levelRun';
import { SURFACES } from '../src/sim/surface';

const MS = STEP * 1000;
const cases = LEVELS.flatMap((level, i) =>
  (['grass', 'canyon', 'ice'] as const).map((place) => ({ level, number: i + 1, place })),
);

// An automatic player with no upgrades and no powerups.
test.each(cases)('level $number can be finished in time with the base ball: $place', ({ level, place }) => {
  const surface = SURFACES[place];
  const r = new LevelRun(level, surface);
  const tried: string[] = [];
  let lastX = -Infinity;
  while (r.status === 'playing') {
    r.advance(MS);
    if (!r.world.settled || Math.abs(r.world.velocity.x) > 0.6) continue;
    // Look a few seconds ahead for each angle and take the one that gets farthest right.
    const from = r.world.position.x;
    let best = { angle: 45, x: -Infinity };
    for (let angle = 25; angle <= 85; angle += 10) {
      const look = new LevelRun({ ...level, spawn: r.world.position, blocks: r.world.blocks }, surface);
      for (let i = 0; i < 12; i++) look.advance(MS);
      if (!look.world.jump(angle, 1)) continue;
      for (let i = 0; i < 300 && look.status === 'playing'; i++) look.advance(MS);
      const x = look.status === 'won' ? 999 : look.world.position.x;
      if (x > best.x) best = { angle, x };
    }
    tried.push(`${r.world.position.x.toFixed(1)}@${best.angle}`);
    // Stuck at the foot of something steep: jump back for a run-up, as a player would.
    if (Math.abs(from - lastX) < 0.5) r.world.jump(60, -1);
    else r.world.jump(best.angle, 1);
    lastX = from;
  }
  expect(r.status, tried.join(' ')).toBe('won');
  expect(r.secondsLeft, tried.join(' ')).toBeGreaterThan(8);
});
