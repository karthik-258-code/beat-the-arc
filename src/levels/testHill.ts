import type { Vec } from '../sim/constants';

/** A 1 m square building block, by its center. */
export type Block = Vec & { angle?: number };

export type Level = { ground: Vec[]; spawn: Vec; killY: number; blocks?: Block[] };

export const testHill: Level = {
  spawn: { x: 0, y: 0.4 },
  killY: -10,
  ground: [
    { x: -10, y: 14 },
    { x: -10, y: 0 },
    { x: 5, y: 0 },
    { x: 11, y: 1.9 }, // gentle slope
    { x: 16, y: 1.9 },
    { x: 17, y: 4 }, // step up to the plateau
    { x: 24, y: 4 },
    { x: 25.5, y: 7.6 }, // tall peak: needs a steep jump
    { x: 27, y: 4 },
    { x: 33, y: 4 },
    { x: 33, y: -20 }, // gap
    { x: 39, y: -20 },
    { x: 39, y: 4 },
    { x: 54, y: 4 },
    { x: 54, y: 18 },
  ],
};
