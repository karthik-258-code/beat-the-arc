import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** Stairs: four steps up, a leap off the top, and a gap at the end. */
export const level4: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 9, y: 0 },
    { x: 10.5, y: 1.7 },
    { x: 17, y: 1.7 },
    { x: 18.5, y: 3.4 },
    { x: 25, y: 3.4 },
    { x: 26.5, y: 5.1 },
    { x: 33, y: 5.1 },
    { x: 34.5, y: 6.8 },
    { x: 43, y: 6.8 },
    { x: 44.5, y: 0.5 }, // the long way down
    { x: 57, y: 0.5 },
    { x: 59.5, y: 1.5 }, // a lip before the gap
    { x: 59.5, y: -24 },
    { x: 64, y: -24 },
    { x: 64, y: 0.4 },
    { x: 78, y: 0.4 },
    { x: 78, y: 18 },
  ],
  blocks: [...house(28.5, 5.1, 2, 2), ...house(50, 0.5, 3, 3)],
  coins: [
    { x: 4, y: 2.5 }, { x: 6, y: 2.8 },
    { x: 14, y: 2.4 }, { x: 22, y: 4.1 }, { x: 29, y: 5.8 }, { x: 30, y: 6.7 },
    { x: 38, y: 7.5 }, { x: 44, y: 8.6 }, { x: 46, y: 7.4 }, { x: 47.5, y: 5.4 }, // falling off the top
    { x: 51.5, y: 1.2 }, { x: 52.5, y: 2.2 },
    { x: 61.8, y: 4.6 },
  ],
  star: { x: 73, y: 1.5 },
  powerups: [
    { id: 'double', x: 12.5, y: 3.6 },
    { id: 'superBounce', x: 40.5, y: 8.2 },
    { id: 'superSpeed', x: 56, y: 2 },
  ],
};
