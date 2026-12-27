import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** Tall peaks. Each has a dip in front, where the ball settles at a good run-up. */
export const level3: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 5, y: 0 },
    { x: 8, y: -0.6 },
    { x: 10.7, y: 0.5 },
    { x: 12.2, y: 2.5 }, // first peak
    { x: 14.2, y: 1.4 },
    { x: 24, y: 1.4 },
    { x: 26, y: 3.4 }, // step up
    { x: 32, y: 3.4 },
    { x: 34.5, y: 2.6 },
    { x: 37.2, y: 3.7 },
    { x: 38.7, y: 5.7 }, // second peak
    { x: 40.9, y: 4.2 },
    { x: 50.5, y: 4.2 },
    { x: 53, y: 5.2 }, // a lip before the gap
    { x: 53, y: -20 },
    { x: 57.8, y: -20 },
    { x: 57.8, y: 3.6 },
    { x: 64, y: 3.6 },
    { x: 66.5, y: 2.9 },
    { x: 69.2, y: 4 },
    { x: 70.6, y: 6.1 }, // third peak
    { x: 72.6, y: 4.6 },
    { x: 84, y: 4.6 },
    { x: 84, y: 20 },
  ],
  blocks: [...house(18, 1.4, 2, 2), ...house(45, 4.2, 2, 3)],
  coins: [
    { x: 4, y: 2.7 }, { x: 11.2, y: 3.7 }, { x: 12.8, y: 3.9 },
    { x: 18.5, y: 2 }, { x: 19.5, y: 2.9 },
    { x: 29, y: 4.1 }, { x: 34.5, y: 3.2 }, { x: 38.7, y: 7 },
    { x: 45.5, y: 5.8 }, { x: 46.5, y: 4.8 },
    { x: 55.4, y: 8 }, { x: 70.6, y: 7.4 },
  ],
  star: { x: 79, y: 5.7 },
  powerups: [
    { id: 'double', x: 8, y: 0.4 },
    { id: 'powerball', x: 31, y: 5.4 },
    { id: 'superBounce', x: 43, y: 6 },
    { id: 'superSpeed', x: 50, y: 5 },
    { id: 'rewind', x: 61, y: 5 },
  ],
};
