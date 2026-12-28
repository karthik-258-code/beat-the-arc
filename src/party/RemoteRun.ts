import type { RunLike, WorldLike } from '../scenes/runLike';
import type { Dir, Vec } from '../sim/constants';
import type { GoalLevel, RunStatus } from '../sim/levelRun';
import type { PowerupId } from '../sim/powerups';
import type { Surface } from '../sim/surface';
import { BASE_BALL } from '../sim/upgrades';
import { BallWorld } from '../sim/world';
import type { Block } from '../levels/testHill';
import { FLAG, POWER_IDS, type BallState, type ClientMessage, type Snapshot } from './protocol';

/** Balls are drawn this far in the past, so there is always a next position to move toward. */
export const DELAY_MS = 100;
const KEEP = 90;
/** Farther apart than this, the ball was put back rather than flying. */
const JUMP_CUT = 2.5;
const STATUS: RunStatus[] = ['playing', 'won', 'lost'];

type Kept = Snapshot & { blocks: [number, number, number][] };
/** A power that just worked, with where the ball was before and after. */
export type UsedPower = { ball: number; id: PowerupId; from: Vec; at: Vec };
export type SeenBall = { id: number; x: number; y: number; r: number; vx: number; vy: number; gone: boolean; state: BallState };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One player's view of a level that runs on the server. It looks like a normal run to the game screen. A big screen has no ball: its `me` is 0. */
export class RemoteRun implements RunLike {
  readonly taken = new Set<number>();
  readonly takenPowerups = new Set<number>();
  readonly world: RemoteWorld;
  private readonly snaps: Kept[] = [];
  /** Server time minus this device's time, from the fastest delivery so far. */
  private offset = -Infinity;
  /** Moment being drawn, in server time. */
  private at = 0;
  private older: Kept | null = null;
  private newer: Kept | null = null;
  private smashed: Required<Block>[] = [];
  private impact = 0;
  private used: UsedPower[] = [];

  constructor(
    readonly level: GoalLevel, readonly me: number, surface: Surface,
    private readonly send: (message: ClientMessage) => void, private readonly now: () => number = () => performance.now(),
  ) {
    this.world = new RemoteWorld(this, surface);
  }

  receive(snap: Snapshot): void {
    this.offset = Math.max(this.offset, snap.at - this.now());
    this.snaps.push({ ...snap, blocks: snap.blocks ?? this.snaps.at(-1)?.blocks ?? [] });
    if (this.snaps.length > KEEP) this.show(this.snaps.shift()!);
  }

  advance(): void {
    // Never backwards, even when a faster delivery corrects the clock.
    this.at = Math.max(this.at, this.now() + this.offset - DELAY_MS);
    while (this.snaps.length && (this.snaps[0].at <= this.at || !this.older)) this.show(this.snaps.shift()!);
    this.newer = this.snaps[0] ?? null;
  }

  /** Everyone's ball at the moment being drawn. */
  get balls(): SeenBall[] {
    const { older, newer } = this;
    if (!older) return [];
    const t = newer ? Math.min(1, Math.max(0, (this.at - older.at) / (newer.at - older.at))) : 0;
    return older.balls.map((a) => {
      const b = newer?.balls.find((ball) => ball.id === a.id);
      const move = b && Math.hypot(b.x - a.x, b.y - a.y) < JUMP_CUT ? t : 0;
      const to = b ?? a;
      return {
        id: a.id, x: mix(a.x, to.x, move), y: mix(a.y, to.y, move), r: mix(a.r, to.r, move), vx: a.vx, vy: a.vy,
        gone: (a.flags & FLAG.gone) !== 0, state: a,
      };
    });
  }

  get mine(): SeenBall | undefined {
    return this.balls.find((b) => b.id === this.me);
  }

  /** The newest news about this player's ball, for deciding what a press does. */
  get latest(): BallState | undefined {
    return (this.snaps.at(-1) ?? this.older)?.balls.find((b) => b.id === this.me);
  }

  get turn(): number | null {
    return this.older?.turn ?? null;
  }

  get status(): RunStatus {
    return STATUS[this.mine?.state.status ?? 0];
  }

  get coins(): number {
    return this.me ? this.mine?.state.coins ?? 0 : this.taken.size;
  }

  get secondsLeft(): number {
    return this.older?.left ?? this.level.seconds;
  }

  get blocks(): Required<Block>[] {
    return (this.older?.blocks ?? this.level.blocks?.map((b): [number, number, number] => [b.x, b.y, b.angle ?? 0]) ?? [])
      .map(([x, y, angle]) => ({ x, y, angle }));
  }

  count(id: PowerupId): number {
    return this.latest?.held[POWER_IDS.indexOf(id)] ?? 0;
  }

  use(id: PowerupId): boolean {
    if (!this.count(id) || (this.turn !== null && this.turn !== this.me)) return false;
    this.send({ t: 'power', id });
    return true;
  }

  doubleJump(dir: Dir): boolean {
    if (!this.count('double') || (this.turn !== null && this.turn !== this.me)) return false;
    this.send({ t: 'double', dir });
    return true;
  }

  jump(angle: number, dir: Dir): boolean {
    this.send({ t: 'jump', angle, dir });
    return true;
  }

  takeSmashed(): Required<Block>[] {
    const taken = this.smashed;
    this.smashed = [];
    return taken;
  }

  /** Powers anyone used since the last call, for drawing their effects. */
  takeUsed(): UsedPower[] {
    const taken = this.used;
    this.used = [];
    return taken;
  }

  takeImpact(): number {
    const { impact } = this;
    this.impact = 0;
    return impact;
  }

  /** The screen has reached this snapshot: its news happens now. */
  private show(snap: Kept): void {
    for (const [ball, power] of snap.used ?? []) {
      const at = snap.balls.find((b) => b.id === ball);
      const from = this.older?.balls.find((b) => b.id === ball) ?? at;
      if (at && from && POWER_IDS[power]) this.used.push({ ball, id: POWER_IDS[power], from: { x: from.x, y: from.y }, at: { x: at.x, y: at.y } });
    }
    this.older = snap;
    snap.coins.forEach((i) => this.taken.add(i));
    snap.powerups.forEach((i) => this.takenPowerups.add(i));
    for (const [x, y] of snap.smashed ?? []) this.smashed.push({ x, y, angle: 0 });
    for (const [id, speed] of snap.hits ?? []) if (id === this.me || !this.me) this.impact = Math.max(this.impact, speed);
  }
}

class RemoteWorld implements WorldLike {
  constructor(private readonly run: RemoteRun, private readonly surface: Surface) {}

  get jumps(): number {
    return this.run.mine?.state.jumps ?? 0;
  }

  get powerArmed(): boolean {
    return this.has(FLAG.power);
  }

  get bounceArmed(): boolean {
    return this.has(FLAG.bounce);
  }

  get settled(): boolean {
    return this.has(FLAG.settled);
  }

  get touching(): boolean {
    return ((this.run.mine?.state.flags ?? 0) & FLAG.touching) !== 0;
  }

  get blocks(): Required<Block>[] {
    return this.run.blocks;
  }

  get drawPosition(): Vec {
    const { x, y } = this.run.mine ?? this.run.level.spawn;
    return { x, y };
  }

  get velocity(): Vec {
    const ball = this.run.mine;
    return { x: ball?.vx ?? 0, y: ball?.vy ?? 0 };
  }

  get rotation(): number {
    return this.run.mine?.r ?? 0;
  }

  canJump(): boolean {
    return this.has(FLAG.canJump);
  }

  jump(angleDeg: number, dir: Dir): boolean {
    return this.canJump() && this.run.jump(angleDeg, dir);
  }

  takeSmashed(): Required<Block>[] {
    return this.run.takeSmashed();
  }

  takeImpact(): number {
    return this.run.takeImpact();
  }

  advance(): void {
    this.run.advance();
  }

  /** The same physics as the server. Other balls may still get in the way. */
  predict(angleDeg: number, dir: Dir): Vec[] {
    const at = this.run.latest ?? this.run.level.spawn;
    const here = new BallWorld({ ...this.run.level, spawn: { x: at.x, y: at.y }, blocks: this.blocks }, this.surface, BASE_BALL);
    here.powerArmed = this.powerArmed;
    return here.predict(angleDeg, dir);
  }

  private has(flag: number): boolean {
    return ((this.run.latest?.flags ?? 0) & flag) !== 0;
  }
}
