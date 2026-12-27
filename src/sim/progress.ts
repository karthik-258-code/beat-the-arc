import type { StoreLike } from './leaderboard';
import type { Difficulty } from './preview';

const STORE_KEY = 'ball-game.stars.v1';
/** From before stars: how many levels were open on this computer. */
const OLD_KEY = 'ball-game.unlocked.v1';

/** One star for finishing a level on each of these. */
export const STAR_FOR: Difficulty[] = ['easy', 'medium', 'hard'];

/** Stars won in the story, kept on this device. One star on a level opens the next. */
export class Progress {
  private readonly won = new Set<string>();
  private readonly alreadyOpen: number = 1;

  constructor(private readonly store: StoreLike, private readonly levels: number) {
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

  get total(): number {
    return Array.from({ length: this.levels }, (_, i) => this.stars(i)).reduce((a, b) => a + b, 0);
  }

  isOpen(level: number): boolean {
    return level < this.levels && (level < this.alreadyOpen || level === 0 || this.stars(level - 1) > 0);
  }

  /** The farthest level that can be played. */
  get farthest(): number {
    let level = this.levels - 1;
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
