import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** Islands: four gaps in a row, with little land between them. */
export const level6: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 9, y: 0 },
    { x: 11, y: 0.9 },
    { x: 11, y: -24 },
    { x: 15.2, y: -24 },
    { x: 15.2, y: 0.8 },
    { x: 24, y: 0.8 },
    { x: 26, y: 1.7 },
    { x: 26, y: -24 },
    { x: 30.4, y: -24 },
    { x: 30.4, y: 2 },
    { x: 39, y: 2 },
    { x: 41, y: 2.9 },
    { x: 41, y: -24 },
    { x: 45.6, y: -24 },
    { x: 45.6, y: 1.2 },
    { x: 54, y: 1.2 },
    { x: 56, y: 2.1 },
    { x: 56, y: -24 },
    { x: 60.6, y: -24 },
    { x: 60.6, y: 0 },
    { x: 74, y: 0 },
    { x: 74, y: 18 },
  ],
  blocks: [...house(35, 2, 2, 2), ...house(66, 0, 2, 3)],
  coins: [
    { x: -5, y: 0.7 }, { x: 5, y: 2.8 }, { x: 12.2, y: 3.9 }, { x: 14.2, y: 3.9 }, { x: 20, y: 1.5 },
    { x: 27.4, y: 4.7 }, { x: 29.2, y: 4.8 }, { x: 35.5, y: 2.7 }, { x: 36.5, y: 3.6 }, { x: 36, y: 6.6 },
    { x: 42.4, y: 5.8 }, { x: 44.4, y: 5.6 }, { x: 50, y: 1.9 }, { x: 57.4, y: 5 }, { x: 59.4, y: 4.7 },
  ],
  star: { x: 70.5, y: 1.1 },
  powerups: [
    { id: 'double', x: 18, y: 2.8 },
    { id: 'rewind', x: 33, y: 4 },
    { id: 'powerball', x: 48.5, y: 3.2 },
  ],
};
