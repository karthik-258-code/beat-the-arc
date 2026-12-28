import type { StoreLike } from './leaderboard';
import { keyOf } from './wallets';

const STORE_KEY = 'ball-game.owned.v2';
/** From when everyone on a device shared what was bought. */
const OLD_KEY = 'ball-game.owned.v1';

/** Balls and stages each player has bought on this device, kept under their names. */
export class Owned {
  private ids = new Set<string>();
  private owner = '';

  constructor(private readonly store: StoreLike) {}

  has(item: { id: string; price: number }): boolean {
    return item.price === 0 || this.ids.has(item.id);
  }

  /** Switches to what this player has bought. Without a name there are only the free ones. */
  open(name: string): void {
    this.owner = name;
    this.ids = new Set();
    if (!name) return;
    const mine = this.read(STORE_KEY)[keyOf(name)];
    this.ids = new Set(strings(mine));
    const old = strings(this.read(OLD_KEY));
    if (!old.length) return;
    // The first player to come back takes over what was bought before.
    for (const id of old) this.ids.add(id);
    this.save();
    try {
      this.store.removeItem(OLD_KEY);
    } catch {
      // Nothing can be changed in blocked storage.
    }
  }

  add(id: string): void {
    this.ids.add(id);
    this.save();
  }

  private save(): void {
    if (!this.owner) return;
    try {
      this.store.setItem(STORE_KEY, JSON.stringify({ ...this.read(STORE_KEY), [keyOf(this.owner)]: [...this.ids] }));
    } catch {
      // It still counts for this visit.
    }
  }

  private read(key: string): Record<string, unknown> {
    try {
      const raw: unknown = JSON.parse(this.store.getItem(key) ?? '{}');
      return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
