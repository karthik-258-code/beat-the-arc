import type { Difficulty } from './preview';

export type Score = { initials: string; score: number; jumps: number; seconds: number };
export type StoreLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Boards = Record<Difficulty, Score[]>;

export const SCORES_KEY = 'ball-game.scores.v1';
const SHOWN = 10;

const empty = (): Boards => ({ easy: [], medium: [], hard: [] });
const better = (a: Score, b: Score) => b.score - a.score || a.jumps - b.jumps || a.seconds - b.seconds;

export function cleanInitials(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
}

/** Best scores for each difficulty, kept on this computer. Works without internet. */
export class Leaderboard {
  private boards: Boards;

  constructor(private readonly store: StoreLike) {
    this.boards = this.load();
  }

  /** Reads the scores again, for a second window that did not write them. */
  reload(): void {
    this.boards = this.load(this.boards);
  }

  top(difficulty: Difficulty): Score[] {
    return [...this.boards[difficulty]];
  }

  /** Place this score would take, counting from 1, or null if it would not be shown. */
  rank(difficulty: Difficulty, score: Score): number | null {
    if (score.score <= 0) return null;
    const place = this.boards[difficulty].filter((s) => better(s, score) <= 0).length + 1;
    return place <= SHOWN ? place : null;
  }

  add(difficulty: Difficulty, score: Score): void {
    this.boards = this.load(this.boards);
    this.boards[difficulty] = [...this.boards[difficulty], score].sort(better).slice(0, SHOWN);
    try {
      this.store.setItem(SCORES_KEY, JSON.stringify(this.boards));
    } catch {
      // Storage is full or blocked: the board still works until the page closes.
    }
  }

  reset(): void {
    this.boards = empty();
    try {
      this.store.removeItem(SCORES_KEY);
    } catch {
      // Nothing was stored, so there is nothing to remove.
    }
  }

  /** Falls back when storage is blocked. Damaged entries are dropped. */
  private load(fallback: Boards = empty()): Boards {
    try {
      const raw = JSON.parse(this.store.getItem(SCORES_KEY) ?? '{}') as Record<string, unknown>;
      const boards = empty();
      for (const difficulty of Object.keys(boards) as Difficulty[]) {
        const list = raw[difficulty];
        if (Array.isArray(list)) boards[difficulty] = list.filter(isScore).sort(better).slice(0, SHOWN);
      }
      return boards;
    } catch {
      return fallback;
    }
  }
}

function isScore(value: unknown): value is Score {
  const s = value as Score | null;
  return (
    typeof s === 'object' && s !== null &&
    typeof s.initials === 'string' && cleanInitials(s.initials) === s.initials &&
    [s.score, s.jumps, s.seconds].every((n) => Number.isFinite(n))
  );
}
