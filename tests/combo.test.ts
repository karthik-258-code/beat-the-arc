import { expect, test } from 'vitest';
import { BestArc } from '../src/sim/bestArc';
import { Combo } from '../src/sim/combo';

test('perfect jumps in a row build a combo, and any miss ends it', () => {
  const combo = new Combo();
  for (const timing of [0, 0, 0]) combo.add(timing);
  expect(combo).toMatchObject({ row: 3, best: 3, perfect: 3 });
  combo.add(-40);
  combo.add(0);
  expect(combo).toMatchObject({ row: 1, best: 3, perfect: 4 });
});

/** One jump of this many meters, ten frames long, then back on the ground. */
function hop(arc: BestArc, from: number, meters: number, jumps: number) {
  for (let i = 1; i <= 10; i++) arc.update({ x: from + (meters * i) / 10, y: i }, jumps, i === 10);
}
test('keeps the path of the farthest jump, in either direction', () => {
  const arc = new BestArc();
  arc.update({ x: 0, y: 0 }, 0, true);
  hop(arc, 0, 5, 1);
  hop(arc, 5, -9, 2);
  hop(arc, -4, 3, 3);
  expect(arc.path[0].x).toBe(5);
  expect(arc.path.at(-1)!.x).toBe(-4);
});

test('being put back after a fall is not part of a jump', () => {
  const arc = new BestArc();
  arc.update({ x: 0, y: 0 }, 0, true);
  arc.update({ x: 1, y: 1 }, 1, false);
  arc.update({ x: 2, y: 1 }, 1, false);
  arc.update({ x: 40, y: 0 }, 1, true);
  expect(arc.path.at(-1)!.x).toBe(2);
});

test('a jump that ends in the star, with no landing, counts too', () => {
  const arc = new BestArc();
  arc.update({ x: 0, y: 0 }, 0, true);
  arc.update({ x: 3, y: 2 }, 1, false);
  expect(arc.path.at(-1)!.x).toBe(3);
});
