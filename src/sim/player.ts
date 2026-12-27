import { levelScore } from './levelRun';
import { NO_UPGRADES, UPGRADE_PRICES, type UpgradeId, type UpgradeLevels } from './upgrades';

export type LevelResult = { won: boolean; coins: number; jumps: number };

/** One person at the game: their coins and upgrades, kept between levels until they walk away. */
export class Player {
  coins = 0;
  /** Coins spent since the last win. They come off the next winning score. */
  owed = 0;
  readonly upgrades: UpgradeLevels = { ...NO_UPGRADES };

  /** Nothing earned or bought yet. */
  get fresh(): boolean {
    return this.coins === 0 && Object.values(this.upgrades).every((step) => step === 0);
  }

  /** Banks the coins and returns the score for this level. */
  finishLevel({ won, coins, jumps }: LevelResult): number {
    if (!won) return 0;
    const score = levelScore(coins - this.owed, jumps);
    this.coins += coins;
    this.owed = 0;
    return score;
  }

  /** Coins for the next step, or null when it is fully upgraded. */
  price(id: UpgradeId): number | null {
    return UPGRADE_PRICES[this.upgrades[id]] ?? null;
  }

  /** Pays for something that only changes looks or places, so it never comes off a score. */
  pay(price: number): boolean {
    if (price > this.coins) return false;
    this.coins -= price;
    return true;
  }

  buy(id: UpgradeId): boolean {
    const price = this.price(id);
    if (price === null || price > this.coins) return false;
    this.coins -= price;
    this.owed += price;
    this.upgrades[id]++;
    return true;
  }
}
