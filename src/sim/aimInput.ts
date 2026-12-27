import { aimAngle } from './aim';
import type { Dir } from './constants';

export type AimSource = 'pointer' | 'key';
export type Aim = { angleDeg: number; dir: Dir };

/** Tracks one aim at a time. Whichever input starts it is the only one that can release it. */
export class AimInput {
  private active: { source: AimSource; dir: Dir; since: number } | null = null;

  press(source: AimSource, dir: Dir, now: number, canJump: boolean): void {
    if (this.active || !canJump) return;
    this.active = { source, dir, since: now };
  }

  release(source: AimSource, now: number): Aim | null {
    if (this.active?.source !== source) return null;
    const aim = this.current(now);
    this.active = null;
    return aim;
  }

  cancel(): void {
    this.active = null;
  }

  current(now: number): Aim | null {
    return this.active && { angleDeg: aimAngle(now - this.active.since), dir: this.active.dir };
  }
}
