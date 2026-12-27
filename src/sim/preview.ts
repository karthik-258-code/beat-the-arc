import type { Vec } from './constants';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** Path steps covered by each dash, and by each gap between dashes. */
const DASH_STEPS = 2;

export function visiblePath(path: Vec[], difficulty: Difficulty): Vec[] {
  if (difficulty === 'hard') return [];
  if (difficulty === 'medium') return path.slice(0, Math.ceil(path.length / 2));
  return path;
}

/** Splits a path into dashes. Counted from the end, so the landing point is always drawn. */
export function dashes(path: Vec[]): [Vec, Vec][] {
  const result: [Vec, Vec][] = [];
  for (let end = path.length - 1; end > 0; end -= DASH_STEPS * 2) {
    result.unshift([path[Math.max(0, end - DASH_STEPS)], path[end]]);
  }
  return result;
}
