import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** Down into a pit, back up its steps, then over a sharp peak and a gap. */
export const level8: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -14,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 9, y: 0 },
    { x: 10, y: -2.2 },
    { x: 17, y: -2.2 },
    { x: 18, y: -4.4 },
    { x: 28, y: -4.4 }, // the bottom
    { x: 29.5, y: -2.7 },
    { x: 36, y: -2.7 },
    { x: 37.5, y: -1 },
    { x: 43, y: -1 },
    { x: 45.5, y: -1.6 }, // a dip, for the run-up
    { x: 48.2, y: -0.5 },
    { x: 49.7, y: 1.5 }, // the peak
    { x: 51.7, y: 0.4 },
    { x: 60, y: 0.4 },
    { x: 62.5, y: 1.4 }, // a lip before the gap
    { x: 62.5, y: -24 },
    { x: 67.2, y: -24 },
    { x: 67.2, y: 0.6 },
    { x: 81, y: 0.6 },
    { x: 81, y: 18 },
  ],
  blocks: [...house(22, -4.4, 2, 3), ...house(56, 0.4, 2, 2)],
  coins: [
    { x: 5, y: 2.8 }, { x: 10.6, y: 1.4 }, { x: 14, y: -1.5 }, { x: 19, y: -1.2 },
    { x: 22.5, y: -3.8 }, { x: 23.5, y: -2.9 }, { x: 26.5, y: -3.7 }, { x: 33, y: -2 },
    { x: 45.5, y: -0.9 }, { x: 48.6, y: 2.7 }, { x: 50, y: 2.9 }, { x: 56.5, y: 1.1 },
    { x: 64, y: 4.5 }, { x: 65.8, y: 4.5 },
  ],
  star: { x: 76.5, y: 1.7 },
  powerups: [
    { id: 'superBounce', x: 7.5, y: 1.6 },
    { id: 'double', x: 31.5, y: -0.8 },
    { id: 'powerball', x: 41, y: 0.8 },
    { id: 'superSpeed', x: 54, y: 2 },
  ],
};
