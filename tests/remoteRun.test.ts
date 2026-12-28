import { expect, test } from 'vitest';
import { LEVELS } from '../src/levels';
import { DELAY_MS, RemoteRun } from '../src/party/RemoteRun';
import { POWER_IDS, type BallState, type ClientMessage, type Snapshot } from '../src/party/protocol';
import { Room } from '../src/server/Room';
import { SURFACES } from '../src/sim/surface';

const ball = (id: number, x: number, over: Partial<BallState> = {}): BallState => ({
  id, x, y: 1, r: 0, vx: 0, vy: 0, flags: 3, jumps: 0, coins: 0, status: 0, held: [1, 0, 0, 0, 0], turns: 10, ...over,
});
const snap = (at: number, balls: BallState[], over: Partial<Snapshot> = {}): Snapshot => ({ t: 'snap', at, left: 60, turn: null, balls, coins: [], powerups: [], ...over });

function view() {
  let now = 5000;
  const sent: ClientMessage[] = [];
  const run = new RemoteRun(LEVELS.grass[0], 1, SURFACES.grass, (m) => sent.push(m), () => now);
  return { run, sent, at: (t: number) => { now = 5000 + t; run.advance(); }, clock: (t: number) => (now = 5000 + t) };
}

test('balls move smoothly between two snapshots, a moment in the past', () => {
  const { run, at, clock } = view();
  run.receive(snap(0, [ball(1, 0), ball(2, 10)]));
  clock(40);
  run.receive(snap(40, [ball(1, 1), ball(2, 10)]));
  at(DELAY_MS + 20);
  expect(run.world.drawPosition.x).toBeCloseTo(0.5);
  expect(run.balls[1].x).toBe(10);
});

test('a ball put back after a fall does not slide across the level', () => {
  const { run, at, clock } = view();
  run.receive(snap(0, [ball(1, 50)]));
  clock(40);
  run.receive(snap(40, [ball(1, 10)]));
  at(DELAY_MS + 20);
  expect(run.world.drawPosition.x).toBe(50);
});

test('late news never moves the picture backwards', () => {
  const { run, at, clock } = view();
  for (let t = 0; t <= 400; t += 40) {
    clock(t + (t % 80 ? 60 : 0));
    run.receive(snap(t, [ball(1, t / 1000)]));
  }
  let last = -1;
  for (let t = 300; t < 700; t += 16) {
    at(t);
    expect(run.world.drawPosition.x).toBeGreaterThanOrEqual(last);
    last = run.world.drawPosition.x;
  }
});

test('coins and debris appear when the picture gets there, and only once', () => {
  const { run, at, clock } = view();
  run.receive(snap(0, [ball(1, 0)], { blocks: [[5, 1, 0], [6, 1, 0]] }));
  at(0);
  clock(40);
  run.receive(snap(40, [ball(1, 0)], { coins: [3], smashed: [[5, 1]], blocks: [[6, 1, 0]] }));
  at(60);
  expect([run.taken.size, run.takeSmashed().length, run.blocks.length]).toEqual([0, 0, 2]);
  at(DELAY_MS + 45);
  expect([run.taken.size, run.takeSmashed().length, run.blocks.length]).toEqual([1, 1, 1]);
  expect(run.takeSmashed().length).toBe(0);
});

test('powers and jumps are asked for only when they can happen', () => {
  const { run, sent, at } = view();
  run.receive(snap(0, [ball(1, 0, { flags: 0 })], { turn: 2 }));
  at(0);
  expect([run.world.jump(45, 1), run.use('powerball'), run.use('rewind')]).toEqual([false, false, false]);
  run.receive(snap(40, [ball(1, 0)], { turn: 1 }));
  at(200);
  expect([run.world.jump(45, 1), run.use('powerball'), run.use('rewind')]).toEqual([true, true, false]);
  expect(sent.map((m) => m.t)).toEqual(['jump', 'power']);
});

test('the dashed path shows where the server will really send the ball', () => {
  let run: RemoteRun | null = null;
  let now = 0;
  const room = new Room('BCDF', { mode: 'together', level: 0, place: 'canyon' });
  room.join({ name: 'A', ball: 'red', power: 'double' }, (m) => {
    if (m.t === 'begin') run = new RemoteRun(LEVELS.canyon[0], 1, SURFACES.canyon, (c) => room.handle(1, c), () => now);
    if (m.t === 'snap') run!.receive(m);
  });
  room.handle(1, { t: 'start' });
  const go = (steps: number) => { for (let i = 0; i < steps; i++) { room.step(); now += 1000 / 60; run!.advance(); } };
  go(60);
  const path = run!.world.predict(50, 1);
  run!.world.jump(50, 1);
  go(40);
  const real = run!.latest!;
  expect(Math.hypot(path[40].x - real.x, path[40].y - real.y)).toBeLessThan(0.1);
});

test('a used power is shown once, with where the ball was before it', () => {
  const { run, at, clock } = view();
  run.receive(snap(0, [ball(1, 5)]));
  clock(33);
  run.receive(snap(33, [ball(1, 1)], { used: [[1, POWER_IDS.indexOf('rewind')]] }));
  at(200);
  const used = run.takeUsed();
  expect(used).toHaveLength(1);
  expect([used[0].ball, used[0].id, used[0].from.x, used[0].at.x]).toEqual([1, 'rewind', 5, 1]);
  expect(run.takeUsed()).toEqual([]);
});
