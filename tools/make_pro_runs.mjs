// Plays every level as the computer and saves its runs as the first ghosts to beat.
// Run again after changing a level or the physics: node tools/make_pro_runs.mjs
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
const { ALL_LEVELS } = await load('/src/levels/index.ts');
const { LevelRun } = await load('/src/sim/levelRun.ts');
const { SURFACES } = await load('/src/sim/surface.ts');

const FRAME = 1000 / 60;
const LOOK_FRAMES = 300;
/** What one more meter toward the star is worth, against 100 for a coin. A higher one hurries more. */
const METERS = [14, 30, 60, 120];
/** A person must be able to beat the run, so it may not get close to every coin. */
const MOST = 0.78;

function lookAhead(run, surface, meter, angle, dir) {
  const { level, world, taken } = run;
  const coins = level.coins.filter((_, i) => !taken.has(i));
  const look = new LevelRun({ ...level, coins, spawn: world.position, blocks: world.blocks }, surface);
  for (let i = 0; i < 12; i++) look.advance(FRAME);
  if (!look.world.jump(angle, dir)) return -Infinity;
  for (let i = 0; i < LOOK_FRAMES && look.status === 'playing'; i++) look.advance(FRAME);
  const reached = look.status === 'won' ? level.star.x : Math.min(level.star.x, look.world.position.x);
  return look.taken.size * 100 + (reached - world.position.x) * meter;
}

function play(level, surface, meter, from) {
  const run = new LevelRun(level, surface);
  let lastX = -Infinity;
  let timesStuck = 0;
  while (run.status === 'playing') {
    const { world } = run;
    if (world.settled && Math.hypot(world.velocity.x, world.velocity.y) <= 0.6) {
      const { x } = world.position;
      // Shorter jumps back each time, for when there is a gap behind.
      let best = { angle: [60, 75, 82][timesStuck++ % 3], dir: -1, value: -Infinity };
      if (Math.abs(x - lastX) >= 0.5) {
        timesStuck = 0;
        for (let angle = from; angle <= 86; angle += 3) {
          const value = lookAhead(run, surface, meter, angle, 1);
          if (value > best.value) best = { angle, dir: 1, value };
        }
      }
      lastX = x;
      // A person needs a moment to aim, so the ghost takes one too.
      const wait = best.angle / 90 * 1600;
      for (let t = 0; t < wait; t += FRAME) run.advance(FRAME);
      world.jump(best.angle, best.dir);
    }
    run.advance(FRAME);
  }
  return run;
}

function best(level, surface) {
  // Other first angles give other runs, for levels where the first ones get stuck.
  for (const from of [20, 21, 22, 23, 24, 25]) {
    const runs = METERS.map((meter) => play(level, surface, meter, from)).filter((run) => run.status === 'won' && run.score > 0);
    const fitting = runs.filter((run) => run.score < level.coins.length * 100 * MOST).sort((a, b) => b.score - a.score)[0];
    if (fitting) return fitting;
  }
  return null;
}

const stage = process.argv[2];
if (stage) {
  // One stage, for the main program below.
  const runs = ALL_LEVELS.filter(({ place }) => place === stage).map(({ number, level }) => {
    const run = best(level, SURFACES[stage]);
    if (!run) {
      console.error(`${stage} ${number} HAS NO FITTING RUN`);
      return null;
    }
    const seconds = Math.round((level.seconds - run.secondsLeft) * 100) / 100;
    console.error(`${stage} ${number}: ${run.coins} of ${level.coins.length} coins, ${run.world.jumps} jumps, ${run.score} points, ${seconds} s`);
    return { score: run.score, jumps: run.world.jumps, seconds, track: run.track };
  });
  console.log(JSON.stringify(runs));
} else {
  // The stages are played side by side.
  const stages = [...new Set(ALL_LEVELS.map(({ place }) => place))];
  const done = await Promise.all(stages.map((id) => promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), id], { maxBuffer: 1e8 })));
  console.log(done.map(({ stderr }) => stderr).join(''));
  const runs = done.flatMap(({ stdout }) => JSON.parse(stdout));
  if (runs.includes(null)) throw new Error('Some levels have no run, so nothing was saved');
  writeFileSync(new URL('../src/levels/proRuns.json', import.meta.url), `[\n${runs.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
}
await server.close();
