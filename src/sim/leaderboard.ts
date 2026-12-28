import { cleanName } from './names';
import type { Difficulty } from './preview';

export type Score = { name: string; score: number; jumps: number; seconds: number };
export type StoreLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** One board for each level and difficulty, such as `1-easy`. */
type Boards = Record<string, Score[]>;

export const SCORES_KEY = 'ball-game.scores.v2';
const SHOWN = 10;

const BOARD_NAME = /^[1-9]\d?-(easy|medium|hard)$/;
const nameOf = (level: number, difficulty: Difficulty) => `${level + 1}-${difficulty}`;
type Result = Omit<Score, 'name'>;
/** Sorts the better result first. */
export const better = (a: Result, b: Result) => b.score - a.score || a.jumps - b.jumps || a.seconds - b.seconds;

/** Best scores for each level and difficulty, kept on this computer. Works without internet. */
export class Leaderboard {
  private boards: Boards;

  constructor(private readonly store: StoreLike) {
    this.boards = this.load();
  }

  /** Reads the scores again, for a second window that did not write them. */
  reload(): void {
    this.boards = this.load(this.boards);
  }

  /** `level` counts from 0. */
  top(level: number, difficulty: Difficulty): Score[] {
    return [...(this.boards[nameOf(level, difficulty)] ?? [])];
  }

  /** Place this score would take, counting from 1, or null if it would not be shown. */
  rank(level: number, difficulty: Difficulty, score: Score): number | null {
    if (score.score <= 0) return null;
    const place = this.top(level, difficulty).filter((s) => better(s, score) <= 0).length + 1;
    return place <= SHOWN ? place : null;
  }

  add(level: number, difficulty: Difficulty, score: Score): void {
    this.boards = this.load(this.boards);
    this.boards[nameOf(level, difficulty)] = [...this.top(level, difficulty), score].sort(better).slice(0, SHOWN);
    try {
      this.store.setItem(SCORES_KEY, JSON.stringify(this.boards));
    } catch {
      // Storage is full or blocked: the board still works until the page closes.
    }
  }

  reset(): void {
    this.boards = {};
    try {
      this.store.removeItem(SCORES_KEY);
    } catch {
      // Nothing was stored, so there is nothing to remove.
    }
  }

  /** Falls back when storage is blocked. Damaged entries are dropped. */
  private load(fallback: Boards = {}): Boards {
    try {
      const raw = JSON.parse(this.store.getItem(SCORES_KEY) ?? '{}') as Record<string, unknown>;
      const boards: Boards = {};
      for (const [name, list] of Object.entries(raw)) {
        if (BOARD_NAME.test(name) && Array.isArray(list)) boards[name] = list.map(withName).filter(isScore).sort(better).slice(0, SHOWN);
      }
      return boards;
    } catch {
      return fallback;
    }
  }
}

/** Scores saved before usernames have initials instead. */
function withName(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'initials' in value ? { name: value.initials, ...value } : value;
}

function isScore(value: unknown): value is Score {
  const s = value as Score | null;
  return (
    typeof s === 'object' && s !== null &&
    typeof s.name === 'string' && cleanName(s.name) === s.name &&
    [s.score, s.jumps, s.seconds].every((n) => Number.isFinite(n))
  );
}
