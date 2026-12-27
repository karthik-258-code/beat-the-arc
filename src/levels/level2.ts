import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** All about smashing: a tower in the way, a row of houses, and a star inside the last one. */
export const level2: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 17, y: 0 },
    { x: 20, y: 2.2 },
    { x: 32, y: 2.2 },
    { x: 35, y: 0.8 },
    { x: 37.5, y: 0.2 }, // a dip before the climb
    { x: 40.2, y: 1.2 },
    { x: 41.8, y: 2.8 },
    { x: 49, y: 2.8 },
    { x: 51.5, y: 3.8 }, // a lip before the gap
    { x: 51.5, y: -24 },
    { x: 56, y: -24 },
    { x: 56, y: 2.4 },
    { x: 74, y: 2.4 },
    { x: 74, y: 18 },
  ],
  blocks: [
    ...house(9, 0, 2, 4),
    ...house(24, 2.2, 4, 2),
    { x: 25.5, y: 4.7 }, { x: 26.5, y: 4.7 },
    ...house(66, 2.4, 3, 3),
  ],
  coins: [
    { x: 4.5, y: 2.6 }, { x: 6.5, y: 2.8 },
    { x: 9.5, y: 1.5 }, { x: 10.5, y: 2.5 },
    { x: 24.5, y: 2.8 }, { x: 25.5, y: 3.8 }, { x: 26.5, y: 2.8 }, { x: 27.5, y: 3.8 },
    { x: 37.5, y: 0.8 }, { x: 45, y: 3.4 },
    { x: 53, y: 6.6 }, { x: 54.8, y: 6.6 },
  ],
  star: { x: 67.5, y: 3.9 },
  powerups: [
    { id: 'superSpeed', x: 2.6, y: 1.9 },
    { id: 'superBounce', x: 22, y: 4.6 },
    { id: 'rewind', x: 43.5, y: 3.6 },
  ],
};
