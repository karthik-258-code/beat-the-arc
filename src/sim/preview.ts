import { BALL_RADIUS, GRAVITY, STEP, type Vec } from './constants';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** True when a ball at p, moving by v, is pressing into the ground. */
function hitsGround(p: Vec, v: Vec, ground: Vec[]): boolean {
  for (let i = 1; i < ground.length; i++) {
    const a = ground[i - 1];
    const b = ground[i];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey)));
    const dx = p.x - (a.x + ex * t);
    const dy = p.y - (a.y + ey * t);
    if (dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS && dx * v.x + dy * v.y < 0) return true;
  }
  return false;
}

/** Predicted ball centers, one per physics step, ending at the first contact. */
export function predictPath(start: Vec, velocity: Vec, ground: Vec[], maxSteps = 600): Vec[] {
  const v = { ...velocity };
  const p = { ...start };
  const path: Vec[] = [];
  for (let i = 0; i < maxSteps; i++) {
    // Same order as Planck: velocity first, then position.
    v.y += GRAVITY * STEP;
    p.x += v.x * STEP;
    p.y += v.y * STEP;
    path.push({ ...p });
    if (hitsGround(p, v, ground)) break;
  }
  return path;
}

export function visiblePath(path: Vec[], difficulty: Difficulty): Vec[] {
  if (difficulty === 'hard') return [];
  if (difficulty === 'medium') return path.slice(0, Math.ceil(path.length / 4));
  return path;
}
