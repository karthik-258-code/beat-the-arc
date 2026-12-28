import type { Vec } from '../sim/constants';
import type { GoalLevel } from '../sim/levelRun';
import type { PowerupId } from '../sim/powerups';
import { house } from './house';
import type { Block } from './testHill';

const FEWEST_COINS = 12;
/** The online leaderboard counts on no level having more. */
const MOST_COINS = 15;
const PIT = 24;

/** Keeps `count` of them, spread evenly, always with the first and the last. */
function spread<T>(all: T[], count: number): T[] {
  if (all.length <= count) return all;
  return Array.from({ length: count }, (_, i) => all[Math.round((i * (all.length - 1)) / (count - 1))]);
}

/**
 * Builds a level from left to right, one piece of land at a time. Each piece starts where the last one
 * ended, and leaves coins where a good jump over it passes. Lengths are in meters.
 */
export class Land {
  private x: number;
  private y = 0;
  private readonly ground: Vec[] = [{ x: -8, y: 16 }, { x: -8, y: 0 }];
  private readonly blocks: Block[] = [];
  private readonly coins: Vec[] = [];
  private readonly spots: Vec[] = [];
  private lowest = 0;

  /** `lip` is the height of the edge in front of a hole. Fast stages need a higher one to stop the ball. */
  constructor(private readonly lip = 0.9) {
    this.x = 6;
    this.point(0, 0);
    this.coin(-2, 2.6);
  }

  private point(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.lowest = Math.min(this.lowest, this.y);
    this.ground.push({ x: this.x, y: this.y });
  }

  /** Measured from the end of the land so far. */
  private coin(dx: number, dy: number): void {
    this.coins.push({ x: this.x + dx, y: this.y + dy });
  }

  private spot(dx: number, dy: number): void {
    this.spots.push({ x: this.x + dx, y: this.y + dy });
  }

  flat(width: number): this {
    this.coin(width / 2, 0.6);
    this.spot(width / 2, 1.7);
    this.point(width, 0);
    return this;
  }

  slope(width: number, rise: number): this {
    this.coin(width / 2, rise / 2 + 0.7);
    this.point(width, rise);
    return this;
  }

  /** A round hill, or a hollow when `height` is below zero. */
  hill(width: number, height: number): this {
    const { x, y } = this;
    if (height > 0) {
      this.coin(width * 0.38, height + 1.6);
      this.coin(width * 0.6, height + 1.9);
    } else {
      this.coin(width * 0.5, height + 0.7);
      this.spot(width * 0.3, 1.2);
    }
    const parts = Math.max(6, Math.round(width / 1.3));
    for (let i = 1; i <= parts; i++) {
      const at = y + (height * (1 - Math.cos((2 * Math.PI * i) / parts))) / 2;
      this.point(x + (width * i) / parts - this.x, at - this.y);
    }
    return this;
  }

  /** A hollow with a raised rim, as a falling rock leaves it. */
  crater(width: number, depth: number, rim = 0.9): this {
    this.point(2, rim);
    this.coin(0, 2.2);
    this.point(width * 0.2, -rim - depth * 0.75);
    this.point(width * 0.15, -depth * 0.25);
    this.coin(width * 0.15, 0.6);
    this.spot(width * 0.15, 2.4);
    this.point(width * 0.3, 0);
    this.point(width * 0.15, depth * 0.25);
    this.point(width * 0.2, depth * 0.75 + rim);
    this.coin(0, 2.2);
    this.point(2, -rim);
    return this;
  }

  /** A hole in the land. A lip in front of it stops a rolling ball. `rise` is how much higher the far side is. */
  gap(width: number, rise = 0): this {
    this.spot(-1.5, 1.8);
    this.point(2.4, this.lip);
    const { x, y } = this;
    this.coin(width * 0.28, 2.6);
    this.coin(width * 0.68, 2.7);
    this.ground.push({ x, y: y - PIT }, { x: x + width, y: y - PIT });
    this.point(width, rise - this.lip);
    return this;
  }

  /** Small pieces of land with holes between them. */
  islands(count: number, width: number, gap: number, rise = 0): this {
    for (let i = 0; i < count; i++) this.gap(gap, rise).flat(width);
    return this;
  }

  /** A sharp point, with a dip before it for the run-up. */
  peak(height: number): this {
    this.point(2.5, -0.6);
    this.coin(0, 0.7);
    this.point(2.7, 0.9);
    this.point(1.5, height - 0.3);
    this.coin(-0.8, 1.2);
    this.coin(0.5, 1.4);
    this.point(2, -1.1);
    this.point(1.5, 1.1 - height);
    return this;
  }

  /** Steps up, or down when `height` is below zero. */
  steps(count: number, width: number, height: number): this {
    for (let i = 0; i < count; i++) {
      this.point(height > 0 ? 1.4 : 0.8, height);
      this.coin(1.2, height > 0 ? 1.8 : 0.7);
      this.spot(width * 0.6, 1.7);
      this.point(width, 0);
    }
    return this;
  }

  /** A row of small sharp teeth. */
  teeth(count: number, height: number): this {
    for (let i = 0; i < count; i++) {
      this.point(1.5, height);
      this.coin(0, 1.5);
      this.point(1.5, -height);
    }
    return this;
  }

  /** A table of rock: steep up, flat on top, steep down. */
  table(width: number, height: number): this {
    this.point(1.3, height);
    this.coin(width * 0.3, 2);
    this.coin(width * 0.6, 0.6);
    this.spot(width * 0.8, 1.7);
    this.point(width, 0);
    this.point(1.3, -height);
    return this;
  }

  /** A long run down that ends in a kick up, for sliding fast. */
  slide(width: number, drop: number): this {
    this.coin(width * 0.3, 0.7 - drop * 0.18);
    this.point(width * 0.3, -drop * 0.18);
    this.point(width * 0.45, -drop * 0.72);
    this.coin(0, 0.7);
    this.point(width * 0.25, -drop * 0.1);
    this.spot(0, 1.4);
    this.point(3, 0.9);
    this.coin(1, 1.7);
    this.point(1.5, 0);
    return this;
  }

  /** Buildings on flat land, with coins inside. */
  town(across: number, up: number): this {
    this.point(3, 0);
    this.blocks.push(...house(this.x, this.y, across, up));
    this.coin(0.5, 0.6);
    this.coin(across - 0.5, Math.min(up, 2) - 0.4);
    this.point(across + 3, 0);
    return this;
  }

  /** A building with a high middle, like a castle. */
  castle(up: number): this {
    this.point(3, 0);
    this.blocks.push(...house(this.x, this.y, 1, up), ...house(this.x + 1, this.y, 2, up - 1), ...house(this.x + 3, this.y, 1, up));
    this.coin(0.5, 0.6);
    this.coin(2, 1.5);
    this.coin(3.5, 0.6);
    this.point(7, 0);
    return this;
  }

  private height(x: number): number {
    const n = this.ground.findIndex((p, k) => k > 0 && this.ground[k - 1].x < x && x <= p.x);
    const [a, b] = [this.ground[n - 1], this.ground[n]];
    return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  }

  /** The next piece of land may have risen over something left on this one. */
  private lift({ x, y }: Vec): Vec {
    return { x, y: Math.max(y, this.height(x) + 0.6) };
  }

  /** Puts one more coin near the ground, in the longest stretch without any. */
  private fillWidest(coins: Vec[], endX: number): void {
    const from = coins.map((c) => c.x);
    const widths = from.map((x, i) => (from[i + 1] ?? endX) - x);
    const order = widths.map((_, i) => i).sort((a, b) => widths[b] - widths[a]);
    for (const i of order) {
      const x = from[i] + widths[i] / 2;
      const y = this.height(x);
      // Not down a hole.
      if (y < this.lowest) continue;
      coins.splice(i + 1, 0, { x, y: y + 0.8 });
      return;
    }
    throw new Error('No room for another coin');
  }

  /** The star stands on the last flat land, before a wall. `powers` are shared out along the way. */
  end(powers: PowerupId[], width = 11): GoalLevel {
    this.point(width, 0);
    this.ground.push({ x: this.x, y: this.y + 17 });
    const star = { x: this.x - 4.5, y: this.y + 1.1 };
    const round = ({ x, y }: Vec) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    const coins = spread(this.coins, MOST_COINS).map((c) => this.lift(c));
    while (coins.length < FEWEST_COINS) this.fillWidest(coins, star.x);
    return {
      spawn: { x: 0, y: 0.4 },
      killY: this.lowest - 9,
      seconds: 60,
      ground: this.ground.map(round),
      blocks: this.blocks.map(round),
      coins: coins.map(round),
      star: round(star),
      powerups: spread(this.spots, powers.length).map((spot, i) => ({ id: powers[i], ...round(this.lift({ x: spot.x, y: spot.y })) })),
    };
  }
}
