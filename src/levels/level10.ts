import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** The climb to the summit, with a bit of everything on the way. */
export const level10: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 5, y: 0 },
    { x: 8, y: -0.6 }, // a dip before the peak
    { x: 10.7, y: 0.5 },
    { x: 12.2, y: 2.5 },
    { x: 14.2, y: 1.6 },
    { x: 23, y: 1.6 },
    { x: 25, y: 2.5 }, // a lip before the gap
    { x: 25, y: -24 },
    { x: 29.4, y: -24 },
    { x: 29.4, y: 2.4 },
    { x: 37, y: 2.4 },
    { x: 38.5, y: 4.1 },
    { x: 45, y: 4.1 },
    { x: 47.5, y: 3.4 },
    { x: 50.2, y: 4.5 },
    { x: 51.7, y: 6.5 }, // second peak
    { x: 53.7, y: 5.4 },
    { x: 62, y: 5.4 },
    { x: 64, y: 6.3 },
    { x: 64, y: -24 },
    { x: 67.4, y: -24 },
    { x: 67.4, y: 6.2 },
    { x: 76, y: 6.2 },
    { x: 77.5, y: 7.9 },
    { x: 91, y: 7.9 }, // the summit
    { x: 91, y: 24 },
  ],
  blocks: [...house(18, 1.6, 2, 3), ...house(41, 4.1, 2, 2), ...house(81, 7.9, 3, 3)],
  coins: [
    { x: 4, y: 2.7 }, { x: 11.2, y: 3.7 }, { x: 12.8, y: 3.9 }, { x: 18.5, y: 2.2 }, { x: 19.5, y: 3.2 },
    { x: 26.4, y: 5.4 }, { x: 28.2, y: 5.4 }, { x: 34, y: 3.1 }, { x: 41.5, y: 4.8 }, { x: 47.5, y: 4.1 },
    { x: 51.7, y: 7.8 }, { x: 58, y: 6.1 }, { x: 65.4, y: 9.2 }, { x: 66.6, y: 9.2 }, { x: 82.5, y: 8.6 },
  ],
  star: { x: 87, y: 9 },
  powerups: [
    { id: 'double', x: 8, y: 0.8 },
    { id: 'superSpeed', x: 21.5, y: 3 },
    { id: 'powerball', x: 32, y: 4.4 },
    { id: 'superBounce', x: 55.5, y: 7 },
    { id: 'rewind', x: 71, y: 8 },
  ],
};
