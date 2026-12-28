import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** A town to knock down, street by street. */
export const level7: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 26, y: 0 },
    { x: 28.5, y: 1.8 },
    { x: 48, y: 1.8 },
    { x: 50.5, y: 2.8 }, // a lip before the gap
    { x: 50.5, y: -24 },
    { x: 55, y: -24 },
    { x: 55, y: 1.6 },
    { x: 76, y: 1.6 },
    { x: 76, y: 18 },
  ],
  blocks: [
    ...house(9, 0, 1, 6),
    ...house(15, 0, 3, 3),
    ...house(32, 1.8, 2, 5),
    ...house(39, 1.8, 3, 2),
    ...house(61, 1.6, 1, 5),
    ...house(67, 1.6, 3, 3),
  ],
  coins: [
    { x: 4.5, y: 2.6 }, { x: 9.5, y: 1.5 }, { x: 9.5, y: 3.5 },
    { x: 15.5, y: 0.6 }, { x: 16.5, y: 1.6 }, { x: 17.5, y: 2.6 }, { x: 22, y: 0.7 },
    { x: 32.5, y: 2.5 }, { x: 33.5, y: 4.4 }, { x: 40.5, y: 2.5 },
    { x: 52, y: 5.4 }, { x: 53.8, y: 5.4 }, { x: 61.5, y: 3.2 }, { x: 68.5, y: 2.3 },
  ],
  star: { x: 72.5, y: 2.7 },
  powerups: [
    { id: 'powerball', x: 5.8, y: 1.4 },
    { id: 'superSpeed', x: 24, y: 1.8 },
    { id: 'superBounce', x: 36.5, y: 3.4 },
    { id: 'superSpeed', x: 57.5, y: 3 },
  ],
};
