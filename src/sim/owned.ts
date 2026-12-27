import type { StoreLike } from './leaderboard';

const STORE_KEY = 'ball-game.owned.v1';

/** Balls and stages bought on this computer. They stay bought for the next visit. */
export class Owned {
  private readonly ids = new Set<string>();

  constructor(private readonly store: StoreLike) {
    try {
      const saved: unknown = JSON.parse(store.getItem(STORE_KEY) ?? '[]');
      if (Array.isArray(saved)) saved.forEach((id) => typeof id === 'string' && this.ids.add(id));
    } catch {
      // Blocked or broken storage: start with the free ones.
    }
  }

  has(item: { id: string; price: number }): boolean {
    return item.price === 0 || this.ids.has(item.id);
  }

  add(id: string): void {
    this.ids.add(id);
    try {
      this.store.setItem(STORE_KEY, JSON.stringify([...this.ids]));
    } catch {
      // It still counts for this visit.
    }
  }
}
