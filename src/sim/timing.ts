import { SWING_MS, type Dir } from './constants';
import type { LevelRun } from './levelRun';

/** Milliseconds from the nearest release that would have collected something. Below zero is early, zero is on target. */
export type Timing = number;

/** Farther off than this, the player was most likely not aiming at anything. */
export const MAX_OFF_MS = 300;
const MS_PER_DEGREE = SWING_MS / 90;
const LOOK_DEGREES = 1.5;
const REFINE_TIMES = 3;

/**
 * Compares a release with the nearest one that would have collected something. Call it before
 * the jump. It pauses after each path it tries, so a game can spread the work over frames.
 * The result is null when nothing was in reach.
 */
export function* rateRelease(run: LevelRun, angleDeg: number, dir: Dir, rising: boolean): Generator<void, Timing | null> {
  const from = run.world.freeze();
  const collects = run.collector();
  const hits = (angle: number) => collects(from.predict(angle, dir));
  // The jump itself is about to collect things, so its own path comes first, at once.
  if (hits(angleDeg)) return 0;
  yield;
  for (let off = LOOK_DEGREES; off * MS_PER_DEGREE <= MAX_OFF_MS; off += LOOK_DEGREES) {
    for (const side of [1, -1]) {
      const angle = angleDeg + off * side;
      if (angle < 0 || angle > 90) continue;
      const hit = hits(angle);
      yield;
      if (!hit) continue;
      let [miss, near] = [off - LOOK_DEGREES, off];
      for (let i = 0; i < REFINE_TIMES; i++) {
        const middle = (miss + near) / 2;
        if (hits(angleDeg + middle * side)) near = middle;
        else miss = middle;
        yield;
      }
      // Too low while the line rises, or too high while it falls, means letting go too soon.
      const early = (side > 0) === rising;
      return near * MS_PER_DEGREE * (early ? -1 : 1);
    }
  }
  return null;
}

/** How close the rated jumps came on average, from 0 to 100, or null when there were none. */
export function ballKnowledge(all: Timing[]): number | null {
  if (!all.length) return null;
  const mean = all.reduce((sum, timing) => sum + Math.max(0, 1 - Math.abs(timing) / MAX_OFF_MS), 0) / all.length;
  return Math.floor(mean * 100);
}

/** What is said about that number, or nothing without one. */
export function knowledgeText(percent: number | null): string {
  if (percent === null) return '';
  const judgment = percent >= 80 ? 'OK, you know ball.' : percent >= 50 ? 'You kind of know ball.' : "You don't know ball.";
  return `Ball knowledge: ${percent}%. ${judgment}`;
}

/** What is said about one jump. */
export function timingText(timing: Timing): string {
  if (timing === 0) return 'Perfect jump';
  return `${Math.max(0.01, Math.abs(timing) / 1000).toFixed(2)} s ${timing < 0 ? 'early' : 'late'}`;
}

/** What is said about a whole run, or nothing when no jump had anything in reach. */
export function timingSummary(all: Timing[]): string {
  if (!all.length) return '';
  const misses = all.filter((t) => t !== 0);
  const onTarget = `${all.length - misses.length} of ${all.length} jumps were perfect`;
  if (!misses.length) return onTarget;
  const mean = misses.reduce((sum, t) => sum + t, 0) / misses.length;
  const size = misses.reduce((sum, t) => sum + Math.abs(t), 0) / misses.length;
  const lean = Math.abs(mean) < size / 2 ? '' : mean < 0 ? ', mostly early' : ', mostly late';
  return `${onTarget}. Misses were off by ${Math.max(0.01, size / 1000).toFixed(2)} s${lean}`;
}
