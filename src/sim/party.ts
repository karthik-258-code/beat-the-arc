import { BALL_RADIUS, STEP, type Dir, type Vec } from './constants';
import { LevelRun, type GoalLevel, type Shared } from './levelRun';
import type { PowerupId } from './powerups';
import type { Surface } from './surface';
import { BallWorld } from './world';

/** Everyone jumps whenever they like, or one player at a time. */
export type PartyMode = 'together' | 'turns';
export type PartyResult = { id: number; won: boolean; coins: number; jumps: number; score: number; seconds: number };

/** Turns each player gets in a level. */
export const ROUNDS = 10;
export const TURN_SECONDS = 12;
/** A turn never waits longer than this for the balls to come to rest. */
export const SETTLE_SECONDS = 8;
/** Room between two balls at the start. */
export const START_GAP = 1.1;
/** A ball that reached the star stays this long, so the star can fly into it. */
const LEAVE_SECONDS = 1;

type Seat = { id: number; run: LevelRun; turns: number; seconds: number; sinceWin: number; out: boolean };

/** Several balls in one level. It knows nothing about screens or networks. */
export class PartyRun {
  readonly coins = new Set<number>();
  readonly powerups = new Set<number>();
  over = false;
  /** Seconds since the level began. */
  time = 0;
  private readonly seats: Seat[] = [];
  /** Whose turn it is, and how it stands. */
  private turn: { seat: Seat; jumped: boolean; seconds: number } | null = null;

  constructor(readonly level: GoalLevel, surface: Surface, readonly mode: PartyMode, players: { id: number; power?: PowerupId }[]) {
    // The party keeps the clock, so the runs never end by themselves.
    const endless = { ...level, seconds: Infinity };
    const shared: Shared = { coins: this.coins, powerups: this.powerups };
    players.forEach(({ id, power }, i) => {
      const run = new LevelRun({ ...endless, spawn: startAt(level, i, players.length) }, surface, undefined, power, shared);
      shared.beside ??= run.world;
      this.seats.push({ id, run, turns: 0, seconds: 0, sinceWin: 0, out: false });
    });
    if (mode === 'turns') this.nextTurn();
  }

  get players(): { id: number; run: LevelRun; out: boolean }[] {
    return this.seats;
  }

  get turnOf(): number | null {
    return this.turn?.seat.id ?? null;
  }

  /** Time left in the level, or in this turn while its player has not jumped. */
  get secondsLeft(): number {
    if (this.mode === 'together') return Math.max(0, this.level.seconds - this.time);
    return this.turn && !this.turn.jumped ? Math.max(0, TURN_SECONDS - this.turn.seconds) : 0;
  }

  turnsLeft(id: number): number {
    return ROUNDS - (this.seat(id)?.turns ?? ROUNDS);
  }

  /** Whether this player may start a jump now, if the ball can. */
  mayJump(id: number): boolean {
    const seat = this.seat(id);
    if (this.over || !seat || seat.run.status !== 'playing') return false;
    return this.mode === 'together' || (this.turn?.seat === seat && !this.turn.jumped);
  }

  jump(id: number, angleDeg: number, dir: Dir): boolean {
    if (!this.mayJump(id) || !this.seat(id)!.run.world.jump(angleDeg, dir)) return false;
    if (this.turn) {
      this.turn.jumped = true;
      this.turn.seconds = 0;
    }
    return true;
  }

  use(id: number, power: PowerupId): boolean {
    return this.mayAct(id) && this.seat(id)!.run.use(power);
  }

  doubleJump(id: number, dir: Dir): boolean {
    return this.mayAct(id) && this.seat(id)!.run.doubleJump(dir);
  }

  /** A player went away. */
  remove(id: number): void {
    const seat = this.seat(id);
    if (!seat) return;
    this.takeOut(seat);
    this.seats.splice(this.seats.indexOf(seat), 1);
    if (this.turn?.seat === seat) this.nextTurn();
    this.checkOver();
  }

  step(): void {
    if (this.over) return;
    this.time += STEP;
    BallWorld.step(this.seats.filter((s) => !s.out).map((s) => s.run.world));
    for (const seat of this.seats) {
      if (seat.run.status !== 'won') seat.seconds = this.time;
      else if (!seat.out && (seat.sinceWin += STEP) >= LEAVE_SECONDS) this.takeOut(seat);
    }
    if (this.turn) this.runTurn(this.turn);
    this.checkOver();
  }

  /** Best first, by the same rules as the leaderboard. Without the star, coins do not count. */
  results(): PartyResult[] {
    return this.seats
      .map(({ id, run, seconds }) => ({
        id, won: run.status === 'won', coins: run.status === 'won' ? run.taken.size : 0, jumps: run.world.jumps,
        score: run.status === 'won' ? run.score : 0, seconds,
      }))
      .sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score || a.jumps - b.jumps || a.seconds - b.seconds);
  }

  /** Powers work at any time together, and only in your own turn otherwise. */
  private mayAct(id: number): boolean {
    return !this.over && (this.mode === 'together' ? this.seat(id) !== undefined : this.turn?.seat.id === id);
  }

  private runTurn(turn: NonNullable<PartyRun['turn']>): void {
    turn.seconds += STEP;
    const { seat, jumped, seconds } = turn;
    if (!jumped) {
      // The clock waits while the ball is still rolling from someone else's hit.
      if (!seat.run.world.settled) turn.seconds = Math.max(0, seconds - STEP);
      if (turn.seconds >= TURN_SECONDS) this.nextTurn();
      return;
    }
    const still = this.seats.every(({ run, out }) => out || run.status === 'won' || (run.world.settled && speed(run.world.velocity) < 0.3));
    if ((seconds > 0.5 && still) || seconds >= SETTLE_SECONDS) this.nextTurn();
  }

  private nextTurn(): void {
    if (this.turn) this.turn.seat.turns++;
    const waiting = this.seats.filter((s) => s.run.status === 'playing' && s.turns < ROUNDS);
    // Fewest turns first keeps the order fair, even after someone leaves.
    const seat = waiting.sort((a, b) => a.turns - b.turns)[0];
    this.turn = seat ? { seat, jumped: false, seconds: 0 } : null;
  }

  private checkOver(): void {
    if (this.over) return;
    const done = this.seats.every((s) => s.out);
    const timeUp = this.mode === 'together' ? this.time >= this.level.seconds : this.turn === null && this.seats.every((s) => s.out || s.run.status === 'playing');
    if (!done && !timeUp) return;
    this.over = true;
    for (const { run } of this.seats) if (run.status === 'playing') run.status = 'lost';
  }

  private takeOut(seat: Seat): void {
    if (seat.out) return;
    seat.out = true;
    seat.run.world.leave();
  }

  private seat(id: number): Seat | undefined {
    return this.seats.find((s) => s.id === id);
  }
}

const speed = (v: Vec) => Math.hypot(v.x, v.y);

/** Side by side on the flat start, around the level's own starting place. */
function startAt(level: GoalLevel, i: number, count: number): Vec {
  return { x: level.spawn.x + (i - (count - 1) / 2) * START_GAP, y: level.spawn.y };
}

export const MAX_PLAYERS = 6;
export const startWidth = (START_GAP * (MAX_PLAYERS - 1)) / 2 + BALL_RADIUS;
