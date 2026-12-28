import type { StoreLike } from './leaderboard';
import { Player } from './player';
import { NO_UPGRADES, UPGRADE_PRICES, type UpgradeId } from './upgrades';

const STORE_KEY = 'ball-game.wallets.v1';
type Saved = { coins: number; owed: number; upgrades: Record<string, number> };

/** Coins and upgrades of everyone who has played on this device, kept under their names. */
export class Wallets {
  constructor(private readonly store: StoreLike) {}

  /** The player with what they had last time. Every change after this is saved. */
  open(name: string): Player {
    const player = new Player();
    const saved = this.load()[keyOf(name)];
    if (saved) {
      player.coins = count(saved.coins);
      player.owed = count(saved.owed);
      for (const id of Object.keys(NO_UPGRADES) as UpgradeId[]) player.upgrades[id] = Math.min(UPGRADE_PRICES.length, count(saved.upgrades?.[id]));
    }
    player.onChange = () => this.save(name, player);
    return player;
  }

  private save(name: string, { coins, owed, upgrades }: Player): void {
    try {
      this.store.setItem(STORE_KEY, JSON.stringify({ ...this.load(), [keyOf(name)]: { coins, owed, upgrades } }));
    } catch {
      // Storage is full or blocked: the coins last for this visit.
    }
  }

  private load(): Record<string, Saved | undefined> {
    try {
      const raw: unknown = JSON.parse(this.store.getItem(STORE_KEY) ?? '{}');
      return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, Saved>) : {};
    } catch {
      return {};
    }
  }
}

/** Names that differ only in capitals are the same name, as on the online leaderboard. */
export const keyOf = (name: string): string => `@${name.toLowerCase()}`;

const count = (value: unknown): number => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : 0);
