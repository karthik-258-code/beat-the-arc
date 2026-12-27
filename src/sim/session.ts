import { LEVELS } from '../levels';
import { levelScore } from './levelRun';
import { NO_UPGRADES, UPGRADE_PRICES, type UpgradeId, type UpgradeLevels } from './upgrades';

export type LevelResult = { coins: number; jumps: number; seconds: number };

/** One player's run through the levels. Everything here is gone when the next run starts. */
export class Session {
  coins = 0;
  jumps = 0;
  seconds = 0;
  readonly upgrades: UpgradeLevels = { ...NO_UPGRADES };
  /** Only runs that play every level can go on the leaderboard. */
  readonly ranked: boolean;
  levelIndex: number;

  constructor(startLevel: number) {
    this.levelIndex = startLevel;
    this.ranked = startLevel === 0;
  }

  get isLast(): boolean {
    return this.levelIndex >= LEVELS.length - 1;
  }

  get score(): number {
    return levelScore(this.coins, this.jumps);
  }

  finishLevel(result: LevelResult): void {
    this.coins += result.coins;
    this.jumps += result.jumps;
    this.seconds += result.seconds;
  }

  next(): void {
    this.levelIndex++;
  }

  /** Coins for the next step, or null when it is fully upgraded. */
  price(id: UpgradeId): number | null {
    return UPGRADE_PRICES[this.upgrades[id]] ?? null;
  }

  buy(id: UpgradeId): boolean {
    const price = this.price(id);
    if (price === null || price > this.coins) return false;
    this.coins -= price;
    this.upgrades[id]++;
    return true;
  }
}
