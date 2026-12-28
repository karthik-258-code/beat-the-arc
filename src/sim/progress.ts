import type { StoreLike } from './leaderboard';
import type { Difficulty } from './preview';

const STORE_KEY = 'ball-game.stars.v1';
/** From before stars: how many levels were open on this computer. */
const OLD_KEY = 'ball-game.unlocked.v1';

/** One star for finishing a level on each of these. */
export const STAR_FOR: Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * Stars won in the story, kept on this device. Every stage has `perStage` levels, and its first is always open.
 * One star on a level opens the next. Levels are numbered over all stages, counting from 0.
 */
export class Progress {
  private readonly won = new Set<string>();
  private readonly alreadyOpen: number = 1;

  constructor(private readonly store: StoreLike, private readonly perStage: number) {
    try {
      this.alreadyOpen = Number(store.getItem(OLD_KEY)) || 1;
      const saved: unknown = JSON.parse(store.getItem(STORE_KEY) ?? '[]');
      if (Array.isArray(saved)) saved.forEach((star) => typeof star === 'string' && this.won.add(star));
    } catch {
      // Blocked or broken storage: start with no stars.
    }
  }

  has(level: number, difficulty: Difficulty): boolean {
    return this.won.has(`${level} ${difficulty}`);
  }

  stars(level: number): number {
    return STAR_FOR.filter((difficulty) => this.has(level, difficulty)).length;
  }

  /** Stars won on the stage that starts with this level. */
  total(first: number): number {
    return Array.from({ length: this.perStage }, (_, i) => this.stars(first + i)).reduce((a, b) => a + b, 0);
  }

  isOpen(level: number): boolean {
    // Levels opened before there were stars are all on the first stage.
    return level % this.perStage === 0 || level < Math.min(this.alreadyOpen, this.perStage) || this.stars(level - 1) > 0;
  }

  /** The farthest level that can be played on the stage that starts with this level. */
  farthest(first: number): number {
    let level = first + this.perStage - 1;
    while (!this.isOpen(level)) level--;
    return level;
  }

  win(level: number, difficulty: Difficulty): void {
    this.won.add(`${level} ${difficulty}`);
    try {
      this.store.setItem(STORE_KEY, JSON.stringify([...this.won]));
    } catch {
      // It still counts for this visit.
    }
  }
}
