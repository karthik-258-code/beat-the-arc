// Plays every level as the computer and saves its runs as the first ghosts to beat.
// Run again after changing a level or the physics: node tools/make_pro_runs.mjs
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const { LEVELS } = await load('/src/levels/index.ts');
const { LevelRun } = await load('/src/sim/levelRun.ts');
const { SURFACES } = await load('/src/sim/surface.ts');

const FRAME = 1000 / 60;
const LOOK_FRAMES = 300;
/** What one more meter toward the star is worth, against 100 for a coin. */
const METER = 14;

function lookAhead(run, angle, dir) {
  const { level, world, taken } = run;
  const coins = level.coins.filter((_, i) => !taken.has(i));
  const look = new LevelRun({ ...level, coins, spawn: world.position, blocks: world.blocks }, SURFACES.grass);
  for (let i = 0; i < 12; i++) look.advance(FRAME);
  if (!look.world.jump(angle, dir)) return -Infinity;
  for (let i = 0; i < LOOK_FRAMES && look.status === 'playing'; i++) look.advance(FRAME);
  const reached = look.status === 'won' ? level.star.x : Math.min(level.star.x, look.world.position.x);
  return look.taken.size * 100 + (reached - world.position.x) * METER;
}

function play(level) {
  const run = new LevelRun(level, SURFACES.grass);
  let lastX = -Infinity;
  let timesStuck = 0;
  while (run.status === 'playing') {
    const { world } = run;
    if (world.settled && Math.hypot(world.velocity.x, world.velocity.y) <= 0.6) {
      const from = world.position.x;
      // Shorter jumps back each time, for when there is a gap behind.
      let best = { angle: [60, 75, 82][timesStuck++ % 3], dir: -1, value: -Infinity };
      if (Math.abs(from - lastX) >= 0.5) {
        timesStuck = 0;
        for (let angle = 20; angle <= 86; angle += 3) {
          const value = lookAhead(run, angle, 1);
          if (value > best.value) best = { angle, dir: 1, value };
        }
      }
      lastX = from;
      // A person needs a moment to aim, so the ghost takes one too.
      const wait = best.angle / 90 * 1600;
      for (let t = 0; t < wait; t += FRAME) run.advance(FRAME);
      world.jump(best.angle, best.dir);
    }
    run.advance(FRAME);
  }
  return run;
}

const runs = LEVELS.map((level, i) => {
  const run = play(level);
  const seconds = Math.round((level.seconds - run.secondsLeft) * 100) / 100;
  console.log(`Level ${i + 1}: ${run.status}, ${run.coins} of ${level.coins.length} coins, ${run.world.jumps} jumps, ${run.score} points, ${seconds} s`);
  if (run.status !== 'won') throw new Error(`Level ${i + 1} was not finished`);
  return { score: run.score, jumps: run.world.jumps, seconds, track: run.track };
});
writeFileSync(new URL('../src/levels/proRuns.json', import.meta.url), `[\n${runs.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
await server.close();
