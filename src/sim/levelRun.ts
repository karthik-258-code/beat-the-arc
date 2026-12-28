import type { Level } from '../levels/testHill';
import { BALL_RADIUS, STEP, type Dir, type Vec } from './constants';
import { DOUBLE_JUMP_ANGLE, POWERUP_RADIUS, type PowerupId, type PowerupSpot } from './powerups';
import type { Surface } from './surface';
import { BASE_BALL, type BallStats } from './upgrades';
import { BallWorld } from './world';

export type GoalLevel = Level & { coins: Vec[]; star: Vec; seconds: number; powerups: PowerupSpot[] };
export type RunStatus = 'playing' | 'won' | 'lost';

export const COIN_RADIUS = 0.22;
export const STAR_RADIUS = 0.6;
export const COIN_VALUE = 100;
export const JUMP_COST = 25;

export function levelScore(coins: number, jumps: number): number {
  return Math.max(0, coins * COIN_VALUE - jumps * JUMP_COST);
}

/** Physics steps between two points of the track. */
export const TRACK_STEPS = 6;

/** What players in the same world share. A coin goes to whoever touches it first. */
export type Shared = { beside?: BallWorld; coins: Set<number>; powerups: Set<number> };

/** One attempt at a level: the ball, what it has collected, the clock and the result. */
export class LevelRun {
  readonly world: BallWorld;
  readonly level: GoalLevel;
  readonly taken = new Set<number>();
  readonly takenPowerups = new Set<number>();
  /** Powers the ball is carrying, and how many of each. */
  private readonly held = new Map<PowerupId, number>();
  status: RunStatus = 'playing';
  /** Where the ball was, as x, y, x, y, for the ghost of this run. */
  readonly track: number[] = [];
  private steps = 0;

  constructor(level: GoalLevel, surface: Surface, ball: BallStats = BASE_BALL, starter?: PowerupId, private readonly shared?: Shared) {
    if (starter) this.held.set(starter, 1);
    this.level = level;
    this.world = new BallWorld(level, surface, ball, shared?.beside);
    this.world.afterStep = () => this.afterStep();
  }

  advance(frameMs: number): void {
    // After a win the ball rolls on while the star is collected. Nothing is counted any more.
    if (this.status !== 'lost') this.world.advance(frameMs);
  }

  count(id: PowerupId): number {
    return this.held.get(id) ?? 0;
  }

  give(id: PowerupId): void {
    this.held.set(id, this.count(id) + 1);
  }

  /** Puts all coins back, for practice. */
  refill(): void {
    this.taken.clear();
  }

  /** Uses one held power. Returns false, and keeps it, when it would do nothing now. */
  use(id: PowerupId): boolean {
    if (this.status !== 'playing' || !this.count(id)) return false;
    const { world } = this;
    const used = {
      powerball: () => !world.powerArmed && (world.powerArmed = true),
      superBounce: () => !world.bounceArmed && (world.bounceArmed = true),
      superSpeed: () => world.burst(),
      rewind: () => world.rewind(),
      double: () => world.airJump(DOUBLE_JUMP_ANGLE, world.velocity.x < 0 ? -1 : 1),
    }[id]();
    if (used) this.held.set(id, this.count(id) - 1);
    return used;
  }

  /** The second tap of a double jump: jumps again toward the side that was tapped. */
  doubleJump(dir: Dir): boolean {
    if (this.status !== 'playing' || !this.count('double')) return false;
    if (!this.world.airJump(DOUBLE_JUMP_ANGLE, dir)) return false;
    this.held.set('double', this.count('double') - 1);
    return true;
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
    if (this.steps % TRACK_STEPS === 0) this.mark();
    this.steps++;
    this.level.coins.forEach((coin, i) => {
      if (this.shared?.coins.has(i) || !this.touches(coin, COIN_RADIUS)) return;
      this.taken.add(i);
      this.shared?.coins.add(i);
    });
    this.level.powerups.forEach((spot, i) => {
      if (this.takenPowerups.has(i) || this.shared?.powerups.has(i) || !this.touches(spot, POWERUP_RADIUS)) return;
      this.takenPowerups.add(i);
      this.shared?.powerups.add(i);
      this.held.set(spot.id, this.count(spot.id) + 1);
    });
    if (this.touches(this.level.star, STAR_RADIUS)) {
      this.status = 'won';
      this.mark();
    } else if (this.secondsLeft <= 1e-9) this.status = 'lost';
  }

  private mark(): void {
    const { x, y } = this.world.position;
    this.track.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
  }

  /** A check for whether a flight would collect anything, out of what is there right now. */
  collector(): (path: Vec[]) => boolean {
    const { coins, powerups, star } = this.level;
    const left = [
      { at: star, reach: BALL_RADIUS + STAR_RADIUS },
      ...coins.filter((_, i) => !this.taken.has(i)).map((at) => ({ at, reach: BALL_RADIUS + COIN_RADIUS })),
      ...powerups.filter((_, i) => !this.takenPowerups.has(i)).map((at) => ({ at, reach: BALL_RADIUS + POWERUP_RADIUS })),
    ];
    return (path) => path.some((p) => left.some(({ at, reach }) => Math.hypot(p.x - at.x, p.y - at.y) <= reach));
  }

  private touches(thing: Vec, radius: number): boolean {
    const p = this.world.position;
    return Math.hypot(p.x - thing.x, p.y - thing.y) <= BALL_RADIUS + radius;
  }
}
