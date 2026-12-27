import { aimAngle, aimRising } from './aim';
import type { Dir } from './constants';

export type AimSource = 'pointer' | 'key';
export type Aim = { angleDeg: number; dir: Dir };
export type BallState = { settled: boolean; canJump: boolean };

/**
 * Tracks one held press at a time. The swing starts once the ball has settled, so a press
 * made in the air or during a bounce waits instead of being lost.
 */
export class AimInput {
  private held: { source: AimSource; dir: Dir; since: number | null } | null = null;

  press(source: AimSource, dir: Dir): void {
    this.held ??= { source, dir, since: null };
  }

  update(now: number, ball: BallState): void {
    if (!this.held) return;
    if (this.held.since === null) {
      if (ball.settled) this.held.since = now;
    } else if (!ball.canJump) {
      this.held.since = null;
    }
  }

  release(source: AimSource, now: number): Aim | null {
    if (this.held?.source !== source) return null;
    const aim = this.current(now);
    this.held = null;
    return aim;
  }

  cancel(): void {
    this.held = null;
  }

  /** True while a press is held but the ball is not ready yet. */
  get waiting(): boolean {
    return this.held !== null && this.held.since === null;
  }

  /** True while the line swings up, false on its way down. */
  rising(now: number): boolean {
    return this.held?.since == null || aimRising(now - this.held.since);
  }

  current(now: number): Aim | null {
    if (!this.held || this.held.since === null) return null;
    return { angleDeg: aimAngle(now - this.held.since), dir: this.held.dir };
  }
}
