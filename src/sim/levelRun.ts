import type { Level } from '../levels/testHill';
import { BALL_RADIUS, STEP, type Vec } from './constants';
import type { Surface } from './surface';
import { BallWorld } from './world';

export type GoalLevel = Level & { coins: Vec[]; star: Vec; seconds: number };
export type RunStatus = 'playing' | 'won' | 'lost';

export const COIN_RADIUS = 0.22;
export const STAR_RADIUS = 0.6;
export const COIN_VALUE = 100;
export const JUMP_COST = 25;

export function levelScore(coins: number, jumps: number): number {
  return Math.max(0, coins * COIN_VALUE - jumps * JUMP_COST);
}

/** One attempt at a level: the ball, what it has collected, the clock and the result. */
export class LevelRun {
  readonly world: BallWorld;
  readonly level: GoalLevel;
  readonly taken = new Set<number>();
  status: RunStatus = 'playing';
  private steps = 0;

  constructor(level: GoalLevel, surface: Surface) {
    this.level = level;
    this.world = new BallWorld(level, surface);
    this.world.afterStep = () => this.afterStep();
  }

  advance(frameMs: number): void {
    if (this.status === 'playing') this.world.advance(frameMs);
  }

  /** Coins that count. Running out of time loses them. */
  get coins(): number {
    return this.status === 'lost' ? 0 : this.taken.size;
  }

  get secondsLeft(): number {
    return Math.max(0, this.level.seconds - this.steps * STEP);
  }

  get score(): number {
    return levelScore(this.coins, this.world.jumps);
  }

  private afterStep(): void {
    if (this.status !== 'playing') return;
    this.steps++;
    this.level.coins.forEach((coin, i) => {
      if (this.touches(coin, COIN_RADIUS)) this.taken.add(i);
    });
    if (this.touches(this.level.star, STAR_RADIUS)) this.status = 'won';
    else if (this.secondsLeft <= 1e-9) this.status = 'lost';
  }

  private touches(thing: Vec, radius: number): boolean {
    const p = this.world.position;
    return Math.hypot(p.x - thing.x, p.y - thing.y) <= BALL_RADIUS + radius;
  }
}
