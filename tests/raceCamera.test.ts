import { expect, test } from 'vitest';
import { frameRace } from '../src/sim/raceCamera';

const star = { x: 60, y: 2 };
const wide = 16 / 9;
const land = { left: -4, right: 68 };
const sees = (view: ReturnType<typeof frameRace>, aspect: number, p: { x: number; y: number }) =>
  Math.abs(p.x - view.x) <= (view.height * aspect) / 2 && Math.abs(p.y - view.y) <= view.height / 2;

test('balls close together are seen from as near as in a normal game', () => {
  const balls = [{ x: 3, y: 1 }, { x: 5, y: 1 }];
  const view = frameRace(balls, star, wide, land);
  expect(view.height).toBe(14);
  expect(balls.every((b) => sees(view, wide, b))).toBe(true);
});

test('it steps back to keep the others in the picture', () => {
  const balls = [{ x: 3, y: 1 }, { x: 30, y: 8 }];
  const view = frameRace(balls, star, wide, land);
  expect(view.height).toBeGreaterThan(14);
  expect(balls.every((b) => sees(view, wide, b))).toBe(true);
});

test.each([wide, 9 / 16])('the first ball is always in the picture, with land in front of it (shape %f)', (aspect) => {
  const first = { x: 55, y: 20 };
  const view = frameRace([{ x: 0, y: 0 }, first], star, aspect, land);
  expect(sees(view, aspect, first)).toBe(true);
  expect(sees(view, aspect, { x: 60, y: 20 })).toBe(true);
});

test('with no ball left it shows the star, and it works when the star is on the left', () => {
  expect(sees(frameRace([], star, wide, land), wide, star)).toBe(true);
  const balls = [{ x: 40, y: 1 }, { x: 30, y: 1 }];
  const view = frameRace(balls, { x: 0, y: 0 }, wide, land);
  expect(balls.every((b) => sees(view, wide, b))).toBe(true);
  expect(sees(view, wide, { x: 25, y: 1 })).toBe(true);
});

test('it never shows what is past the ends of the land', () => {
  for (const x of [-3, 30, 59, 67]) {
    const { x: at, height } = frameRace([{ x, y: 1 }], star, wide, land);
    expect(at - (height * wide) / 2).toBeGreaterThanOrEqual(land.left);
    expect(at + (height * wide) / 2).toBeLessThanOrEqual(land.right);
    expect(sees({ x: at, y: 1, height }, wide, { x, y: 1 })).toBe(true);
  }
});
