import type { GoalLevel } from '../sim/levelRun';
import { testHill } from './testHill';

/** Where the tutorial is played. Coins are on both sides of every resting place. The star is out of sight, and there is no clock. */
export const practice: GoalLevel = {
  ...testHill,
  seconds: Infinity,
  star: { x: 0, y: 500 },
  powerups: [],
  coins: [
    { x: -7, y: 1.5 }, { x: -4, y: 2 }, { x: 3.5, y: 2 }, { x: 6.5, y: 2.6 }, { x: 10, y: 4 }, { x: 14, y: 3.6 }, { x: 19, y: 6 }, { x: 22, y: 6.4 },
    { x: 29.5, y: 6 }, { x: 32, y: 6.4 }, { x: 36, y: 7 }, { x: 41, y: 6 }, { x: 45, y: 6 }, { x: 49, y: 6 }, { x: 52, y: 6.4 },
  ],
};
