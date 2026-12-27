import { expect, test } from 'vitest';
import { BALL_RADIUS, STEP } from '../src/sim/constants';
import { SURFACES } from '../src/sim/surface';
import { BallWorld } from '../src/sim/world';

const flat = { ground: [{ x: -200, y: 0 }, { x: 200, y: 0 }], spawn: { x: 0, y: BALL_RADIUS }, killY: -10 };

test('reports how hard the ball lands, once, and stays quiet at launch and at rest', () => {
  const w = new BallWorld(flat, SURFACES.grass);
  const go = (steps: number) => {
    const hits: number[] = [];
    for (let i = 0; i < steps; i++) {
      w.advance(STEP * 1000);
      const hit = w.takeImpact();
      if (hit > 1) hits.push(hit);
    }
    return hits;
  };
  expect(go(60)).toEqual([]);
  w.jump(90, 1);
  expect(go(20)).toEqual([]); // leaving the ground is not a landing
  const hits = go(400);
  expect(hits[0]).toBeGreaterThan(12);
  expect(hits[1]).toBeLessThan(hits[0] * 0.7);
  expect(go(60)).toEqual([]);
});
