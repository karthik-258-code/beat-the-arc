import { expect, test } from 'vitest';
import type { Level } from '../src/levels/testHill';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { SURFACES } from '../src/sim/surface';
import { BallWorld } from '../src/sim/world';
import { PLACES as PLACE_STYLES } from '../src/theme/places';

const MS = STEP * 1000;
const PLACES = PLACE_STYLES.map((p) => p.id);
const flat = (y = BALL_RADIUS): Level => ({
  ground: [{ x: -500, y: 0 }, { x: 500, y: 0 }],
  spawn: { x: 0, y },
  killY: -10,
});
const run = (w: BallWorld, ms: number) => {
  for (let t = 0; t < ms; t += MS) w.advance(MS);
};
const slope = (deg: number): Level => {
  const rise = Math.tan((deg * Math.PI) / 180);
  return {
    ground: [{ x: -400, y: -400 * rise }, { x: 400, y: 400 * rise }],
    spawn: { x: 0, y: BALL_RADIUS / Math.cos((deg * Math.PI) / 180) },
    killY: -1000,
  };
};

test.each(PLACES)('%s returns its own share of landing speed', (place) => {
  const w = new BallWorld(flat(4), SURFACES[place]);
  let down = 0;
  let up = 0;
  for (let i = 0; i < 120 && up === 0; i++) {
    down = Math.max(down, -w.velocity.y);
    w.advance(MS);
    if (w.velocity.y > 0) up = w.velocity.y;
  }
  expect(up / down).toBeGreaterThan(SURFACES[place].bounce - 0.06);
  expect(up / down).toBeLessThan(SURFACES[place].bounce + 0.06);
});

test('the ball travels farthest on ice, then in the canyon, on grass and on sand', () => {
  const stop = (place: 'grass' | 'canyon' | 'ice' | 'sand') => {
    // Same surface without wind, so only the ground is compared.
    const w = new BallWorld(flat(), { ...SURFACES[place], wind: 0 });
    run(w, 500);
    w.jump(20, 1);
    for (let i = 0; i < 60 * 40 && !w.resting; i++) w.advance(MS);
    expect(w.resting, place).toBe(true);
    return w.position.x;
  };
  const [sand, grass, canyon, ice] = (['sand', 'grass', 'canyon', 'ice'] as const).map(stop);
  expect(grass).toBeGreaterThan(sand);
  expect(canyon).toBeGreaterThan(grass);
  expect(ice).toBeGreaterThan(canyon * 1.5);
});

test('a rolling ball slows by the same amount each moment, then stops without reversing', () => {
  const w = new BallWorld(flat(), SURFACES.grass);
  run(w, 500);
  w.jump(10, 1);
  for (let i = 0; i < 600 && !w.settled; i++) w.advance(MS);
  run(w, 300); // spin catches up with speed
  const speeds = [w.velocity.x];
  for (let i = 0; i < 4; i++) {
    run(w, 200);
    speeds.push(w.velocity.x);
  }
  const drops = speeds.slice(1).map((v, i) => speeds[i] - v);
  expect(speeds.at(-1)).toBeGreaterThan(0.5);
  for (const d of drops) expect(Math.abs(d - drops[0])).toBeLessThan(0.05);
  let slowest = Infinity;
  for (let i = 0; i < 600; i++) {
    w.advance(MS);
    slowest = Math.min(slowest, w.velocity.x);
  }
  expect(w.resting).toBe(true);
  expect(slowest).toBeGreaterThan(-0.01);
});

test('wind carries a flying ball but does not move a resting one', () => {
  const land = (wind: number) => {
    const w = new BallWorld(flat(), { ...SURFACES.canyon, wind });
    run(w, 3000);
    expect(w.resting).toBe(true);
    expect(Math.abs(w.position.x)).toBeLessThan(0.05);
    return w.predict(60, 1).at(-1)!.x;
  };
  expect(SURFACES.canyon.wind).not.toBe(0);
  expect(land(3)).toBeGreaterThan(land(0) + 1);
  expect(land(-3)).toBeLessThan(land(0) - 1);
});

test('grass holds a slope that ice does not', () => {
  const after = (place: 'grass' | 'ice') => {
    const w = new BallWorld(slope(15), SURFACES[place]);
    run(w, 2000);
    return w;
  };
  expect(after('grass').resting).toBe(true);
  expect(after('ice').position.x).toBeLessThan(-1);
});

test('a jump on the moon goes higher and farther, and the ball still rests there', () => {
  const flight = (place: 'grass' | 'moon') => {
    const w = new BallWorld(flat(), SURFACES[place]);
    run(w, 1000);
    expect(w.resting, place).toBe(true);
    const path = w.predict(60, 1);
    return { top: Math.max(...path.map((p) => p.y)), far: path.at(-1)!.x };
  };
  expect(flight('moon').top).toBeGreaterThan(flight('grass').top * 1.4);
  expect(flight('moon').far).toBeGreaterThan(flight('grass').far * 1.4);
});

test('lower gravity pulls less on slopes too, so a held slope still holds', () => {
  const w = new BallWorld(slope(15), SURFACES.moon);
  run(w, 2000);
  expect(w.resting).toBe(true);
});
