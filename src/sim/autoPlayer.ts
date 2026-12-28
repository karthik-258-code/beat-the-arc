import type { Dir } from './constants';
import { LevelRun } from './levelRun';
import type { Surface } from './surface';

export type Plan = { angle: number; dir: Dir };

/** Jumps back for a run-up. Steeper ones are shorter, for when there is a gap behind. */
const BACK_ANGLES = [60, 75, 82];
const LOOK_STEPS = 300;
const FRAME_MS = 1000 / 60;

/** Plays a level by itself, for the idle screen and for checking that levels can be finished. */
export class AutoPlayer {
  private lastX = -Infinity;
  private timesStuck = 0;

  constructor(private readonly run: LevelRun, private readonly surface: Surface) {}

  /** The ball is still enough to plan from. */
  get ready(): boolean {
    const { world, status } = this.run;
    // Sliding down the wall of a gap touches the land too, but it is not a place to stop.
    return status === 'playing' && world.settled && Math.hypot(world.velocity.x, world.velocity.y) <= 0.6;
  }

  /**
   * Looks a few seconds ahead for each angle and picks the one that ends nearest the star.
   * It pauses after each angle, so a game can spread the work over several frames.
   */
  *think(): Generator<void, Plan> {
    const { level, world } = this.run;
    const from = world.position;
    const { blocks } = world;
    const dir: Dir = from.x > level.star.x ? -1 : 1;
    let best = { angle: 45, off: Infinity };
    for (let angle = 25; angle <= 85; angle += 10) {
      const look = new LevelRun({ ...level, spawn: from, blocks }, this.surface);
      for (let i = 0; i < 12; i++) look.advance(FRAME_MS);
      if (look.world.jump(angle, dir)) {
        for (let i = 0; i < LOOK_STEPS && look.status === 'playing'; i++) look.advance(FRAME_MS);
        const off = look.status === 'won' ? -1 : Math.abs(level.star.x - look.world.position.x);
        if (off < best.off) best = { angle, off };
      }
      yield;
    }
    // Stuck at the foot of something steep: jump back for a run-up, as a person would.
    const stuck = Math.abs(from.x - this.lastX) < 0.5;
    this.lastX = from.x;
    if (!stuck) {
      this.timesStuck = 0;
      return { angle: best.angle, dir };
    }
    return { angle: BACK_ANGLES[this.timesStuck++ % BACK_ANGLES.length], dir: dir === 1 ? -1 : 1 };
  }
}
