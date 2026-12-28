import type { GoalLevel } from '../sim/levelRun';

/** Rolling hills. The ball gathers in the dips, so each jump has to clear the next crest. */
export const level5: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -14,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 7, y: 0 },
    { x: 10, y: -1.6 },
    { x: 13, y: -2.2 },
    { x: 16, y: -1.2 },
    { x: 19, y: 0.8 }, // first crest
    { x: 22, y: -0.4 },
    { x: 25, y: -1.8 },
    { x: 28, y: -0.9 },
    { x: 31.5, y: 1.6 }, // second
    { x: 34.5, y: 0.2 },
    { x: 37.5, y: -1 },
    { x: 40.5, y: 0 },
    { x: 44, y: 2.6 }, // third
    { x: 47, y: 1.4 },
    { x: 55, y: 1.4 },
    { x: 57.5, y: 2.4 }, // a lip before the gap
    { x: 57.5, y: -24 },
    { x: 62.2, y: -24 },
    { x: 62.2, y: 1 },
    { x: 68, y: -0.8 },
    { x: 71, y: -0.8 },
    { x: 74, y: 0.6 },
    { x: 82, y: 0.6 },
    { x: 82, y: 18 },
  ],
  coins: [
    { x: 4, y: 2.7 }, { x: 13, y: -1.5 }, { x: 17.4, y: 3 }, { x: 19, y: 3.4 }, { x: 20.6, y: 3 },
    { x: 25, y: -1.1 }, { x: 30, y: 3.8 }, { x: 31.8, y: 4.2 }, { x: 37.5, y: -0.3 },
    { x: 42.4, y: 4.8 }, { x: 44.2, y: 5.2 }, { x: 51, y: 2.1 }, { x: 60, y: 5.6 }, { x: 69.5, y: -0.1 },
  ],
  star: { x: 78, y: 1.7 },
  powerups: [
    { id: 'superSpeed', x: 9, y: 0.6 },
    { id: 'double', x: 26.5, y: 1.4 },
    { id: 'powerball', x: 49, y: 3 },
  ],
};
