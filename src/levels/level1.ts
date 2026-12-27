import type { GoalLevel } from '../sim/levelRun';

/** Teaches one thing at a time: jump, smash, aim steeply, clear a gap. */
export const level1: GoalLevel = {
  spawn: { x: 0, y: 0.4 },
  killY: -12,
  seconds: 60,
  ground: [
    { x: -8, y: 14 },
    { x: -8, y: 0 },
    { x: 10, y: 0 },
    { x: 16, y: 1.8 },
    { x: 25, y: 1.8 },
    { x: 28, y: 0.6 },
    { x: 30.5, y: 0 }, // a dip, so the ball settles where the run-up is right
    { x: 33.2, y: 1 },
    { x: 34.6, y: 2.7 }, // sharp peak: needs a steep jump
    { x: 36.5, y: 1.5 },
    { x: 49, y: 1.5 },
    { x: 51.5, y: 2.6 }, // a lip, so a rolling ball does not drop into the gap
    { x: 51.5, y: -24 },
    { x: 56, y: -24 },
    { x: 56, y: 1.5 },
    { x: 70, y: 1.5 },
    { x: 70, y: 16 },
  ],
  blocks: [
    // A small house on the plateau.
    { x: 20.5, y: 2.3 }, { x: 21.5, y: 2.3 }, { x: 22.5, y: 2.3 },
    { x: 20.5, y: 3.3 }, { x: 21.5, y: 3.3 }, { x: 22.5, y: 3.3 },
    { x: 21.5, y: 4.3 },
  ],
  coins: [
    { x: 3, y: 2.3 }, { x: 5, y: 2.9 }, { x: 7, y: 2.3 }, // along a 45 degree jump
    { x: 20.5, y: 2.4 }, { x: 21.5, y: 3.4 }, { x: 22.5, y: 2.4 }, // inside the house
    { x: 30.5, y: 0.6 },
    { x: 33.4, y: 3.7 }, { x: 34.8, y: 4 }, // above the peak
    { x: 42, y: 2 },
    { x: 52.5, y: 5 }, { x: 54.2, y: 5.4 }, { x: 56, y: 5 }, // over the gap
  ],
  star: { x: 66, y: 2.6 },
  powerups: [
    { id: 'double', x: 13, y: 3.2 },
    { id: 'powerball', x: 27.5, y: 3.4 },
    { id: 'superSpeed', x: 40, y: 3.2 },
  ],
};
