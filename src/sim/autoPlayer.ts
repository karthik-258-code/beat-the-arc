import type { Dir } from './constants';
import { LevelRun } from './levelRun';
import type { Surface } from './surface';

export type Plan = { angle: number; dir: Dir };

const LOOK_STEPS = 300;
const FRAME_MS = 1000 / 60;

/** Plays a level by itself, for the idle screen and for checking that levels can be finished. */
export class AutoPlayer {
  private lastX = -Infinity;

  constructor(private readonly run: LevelRun, private readonly surface: Surface) {}

  /** The ball is still enough to plan from. */
  get ready(): boolean {
    const { world, status } = this.run;
    return status === 'playing' && world.settled && Math.abs(world.velocity.x) <= 0.6;
  }

  /**
   * Looks a few seconds ahead for each angle and picks the one that gets farthest right.
   * It pauses after each angle, so a game can spread the work over several frames.
   */
  *think(): Generator<void, Plan> {
    const { level, world } = this.run;
    const from = world.position;
    const { blocks } = world;
    let best = { angle: 45, x: -Infinity };
    for (let angle = 25; angle <= 85; angle += 10) {
      const look = new LevelRun({ ...level, spawn: from, blocks }, this.surface);
      for (let i = 0; i < 12; i++) look.advance(FRAME_MS);
      if (look.world.jump(angle, 1)) {
        for (let i = 0; i < LOOK_STEPS && look.status === 'playing'; i++) look.advance(FRAME_MS);
        const x = look.status === 'won' ? Infinity : look.world.position.x;
        if (x > best.x) best = { angle, x };
      }
      yield;
    }
    // Stuck at the foot of something steep: jump back for a run-up, as a person would.
    const stuck = Math.abs(from.x - this.lastX) < 0.5;
    this.lastX = from.x;
    return stuck ? { angle: 60, dir: -1 } : { angle: best.angle, dir: 1 };
  }
}
