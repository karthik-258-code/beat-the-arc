import type { GoalLevel } from '../sim/levelRun';
import { house } from './house';

/** Downhill all the way: long slopes that end in ramps, each dropping to the next. */
export const level9: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -28,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 7, y: 0 },
    { x: 14, y: -3 },
    { x: 17, y: -3.4 },
    { x: 20, y: -2.4 }, // first ramp
    { x: 20.6, y: -7 },
    { x: 29, y: -7 },
    { x: 36, y: -10 },
    { x: 39, y: -10.4 },
    { x: 42, y: -9.4 }, // second ramp
    { x: 42.6, y: -14 },
    { x: 54, y: -14 },
    { x: 56.5, y: -13 }, // a lip before the gap
    { x: 56.5, y: -40 },
    { x: 61.3, y: -40 },
    { x: 61.3, y: -14.4 },
    { x: 68, y: -16.6 },
    { x: 71, y: -16.6 },
    { x: 73.7, y: -15.5 },
    { x: 75.2, y: -13.5 }, // one last peak
    { x: 77.2, y: -14.6 },
    { x: 89, y: -14.6 },
    { x: 89, y: 2 },
  ],
  blocks: [...house(25, -7, 2, 3), ...house(48, -14, 3, 3)],
  coins: [
    { x: 4, y: 2.7 }, { x: 12, y: -1.4 }, { x: 17, y: -2.7 }, { x: 22, y: -1 }, { x: 24, y: -2.4 },
    { x: 25.5, y: -5.4 }, { x: 26.5, y: -6.3 }, { x: 33, y: -7.8 }, { x: 39, y: -9.7 },
    { x: 44, y: -8 }, { x: 46, y: -9.4 }, { x: 49.5, y: -13.3 }, { x: 59, y: -9.8 }, { x: 69.5, y: -15.9 }, { x: 75.2, y: -12 },
  ],
  star: { x: 84.5, y: -13.5 },
  powerups: [
    { id: 'superSpeed', x: 9.5, y: 0.6 },
    { id: 'superBounce', x: 31, y: -6 },
    { id: 'rewind', x: 53, y: -12 },
    { id: 'double', x: 64, y: -13 },
  ],
};
