import { SWING_MS, type Dir, type Vec } from './constants';

/** Aim angle in degrees: 0 (flat) up to 90 (straight up) and back, repeating. */
export function aimAngle(heldMs: number): number {
  const t = (Math.max(0, heldMs) / SWING_MS) % 2;
  return 90 * (t <= 1 ? t : 2 - t);
}

/** True while the angle is going up. */
export function aimRising(heldMs: number): boolean {
  return (Math.max(0, heldMs) / SWING_MS) % 2 <= 1;
}

export function jumpVelocity(angleDeg: number, dir: Dir, speed: number): Vec {
  const a = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(a) * speed * dir, y: Math.sin(a) * speed };
}
