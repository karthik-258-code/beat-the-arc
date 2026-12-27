import { STEP, type Vec } from './constants';
import { better, cleanInitials, type StoreLike } from './leaderboard';
import { TRACK_STEPS } from './levelRun';
import type { Difficulty } from './preview';

export type RunRecord = { score: number; jumps: number; seconds: number; track: number[] };
/** `name` is the initials, empty until they are entered, or "Pro" for the computer's run. */
export type Ghost = RunRecord & { name: string };

export const GHOSTS_KEY = 'ball-game.ghosts.v1';
export const PRO = 'Pro';
const POINT_SECONDS = TRACK_STEPS * STEP;
/** A gap this wide between two points is the ball being put back, not flying. */
const JUMP_CUT = 3;

/** Where the ghost is at this time, or null once it has reached the star. */
export function ghostAt({ track, seconds }: RunRecord, time: number): Vec | null {
  if (time >= seconds) return null;
  const last = track.length / 2 - 1;
  const i = Math.min(last, Math.floor(time / POINT_SECONDS));
  const a = { x: track[i * 2], y: track[i * 2 + 1] };
  if (i === last) return a;
  const b = { x: track[i * 2 + 2], y: track[i * 2 + 3] };
  if (Math.hypot(b.x - a.x, b.y - a.y) > JUMP_CUT) return a;
  const t = time / POINT_SECONDS - i;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * The run to beat on each level and difficulty. It starts as the computer's run, and every
 * better run takes its place. Read fresh each time, because the second window can clear it.
 */
export class Ghosts {
  constructor(private readonly store: StoreLike, private readonly pros: RunRecord[]) {}

  best(level: number, difficulty: Difficulty): Ghost {
    return this.load()[keyOf(level, difficulty)] ?? { ...this.pros[level], name: PRO };
  }

  /** Keeps this run if it beats the best one. */
  offer(level: number, difficulty: Difficulty, run: RunRecord): boolean {
    if (better(run, this.best(level, difficulty)) >= 0) return false;
    this.save(level, difficulty, { ...run, name: '' });
    return true;
  }

  /** Puts initials on the best run. */
  sign(level: number, difficulty: Difficulty, initials: string): void {
    const best = this.best(level, difficulty);
    if (best.name === '') this.save(level, difficulty, { ...best, name: cleanInitials(initials) });
  }

  clear(): void {
    try {
      this.store.removeItem(GHOSTS_KEY);
    } catch {
      // Nothing was stored, so there is nothing to remove.
    }
  }

  private save(level: number, difficulty: Difficulty, ghost: Ghost): void {
    try {
      this.store.setItem(GHOSTS_KEY, JSON.stringify({ ...this.load(), [keyOf(level, difficulty)]: ghost }));
    } catch {
      // Storage is full or blocked: the last ghost stays.
    }
  }

  /** Damaged runs are dropped. */
  private load(): Record<string, Ghost> {
    try {
      const raw = JSON.parse(this.store.getItem(GHOSTS_KEY) ?? '{}') as Record<string, unknown>;
      return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, Ghost] => isGhost(entry[1])));
    } catch {
      return {};
    }
  }
}

const keyOf = (level: number, difficulty: Difficulty) => `${level + 1}-${difficulty}`;

function isGhost(value: unknown): value is Ghost {
  const g = value as Ghost | null;
  return (
    typeof g === 'object' && g !== null &&
    typeof g.name === 'string' && cleanInitials(g.name) === g.name &&
    [g.score, g.jumps, g.seconds].every((n) => Number.isFinite(n)) &&
    Array.isArray(g.track) && g.track.length >= 2 && g.track.length % 2 === 0 && g.track.every((n) => Number.isFinite(n))
  );
}
