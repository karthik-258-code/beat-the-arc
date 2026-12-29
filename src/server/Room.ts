import { LEVELS } from '../levels';
import {
  EMOJIS, FLAG, MAX_PLAYERS, POWER_IDS,
  type BallState, type ClientMessage, type Look, type Member, type RoomInfo, type ServerMessage, type Setup,
} from '../party/protocol';
import { cleanName } from '../sim/names';
import { STEP } from '../sim/constants';
import { PartyRun, type PartyResult } from '../sim/party';
import type { PowerupId } from '../sim/powerups';
import { SURFACES } from '../sim/surface';
import { BALLS } from '../theme/balls';
import { PLACES } from '../theme/places';

export type Send = (message: ServerMessage) => void;
type Seat = Member & {
  power: PowerupId; send: Send; lastEmoji: number;
  /** The last race at a booth this player was in, counting from 1. */
  raced: number;
};

/** A snapshot goes out every this many steps: 30 each second. */
const SNAPSHOT_STEPS = 2;
const EMOJI_GAP_MS = 400;
/** People who may wait in line at a booth. */
export const MAX_LINE = 30;
/** Seconds before a race with one player, with more, and with every place taken. */
export const WAIT = { alone: 20, some: 12, full: 6 };
/** Long enough to read who won before the next race. */
export const BETWEEN_RACES = 14;
/** Softer landings make no sound. */
const HIT_SPEED = 1.2;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** One group of players and the level they are in. Everything a device says is checked here. */
export class Room {
  private readonly seats: Seat[] = [];
  private host = 0;
  private nextId = 1;
  private run: PartyRun | null = null;
  private steps = 0;
  private lastBlocks = '';
  private smashed: [number, number][] = [];
  private hits = new Map<number, number>();
  private used: [number, number][] = [];
  /** When someone last did something, to close forgotten rooms. */
  lastUsed = Date.now();
  /** Seconds until the next race at a booth, or null while it has no reason to start. */
  private countdown: number | null = null;
  private held = false;
  private races = 0;

  constructor(readonly code: string, private setup: Setup, private readonly address?: string, private readonly screen: Send | null = null) {
    this.setup = checkSetup(setup);
  }

  get empty(): boolean {
    return this.seats.length === 0;
  }

  get playing(): boolean {
    return this.run !== null;
  }

  /** A booth has a big screen, and starts races by itself for whoever is first in line. */
  get isBooth(): boolean {
    return this.screen !== null;
  }

  /** Returns the new player's id, or null when the room is full. */
  join(look: Look, send: Send): number | null {
    if (this.seats.length >= (this.isBooth ? MAX_LINE : MAX_PLAYERS)) return null;
    this.lastUsed = Date.now();
    const id = this.nextId++;
    const name = cleanName(String(look.name)).trim() || `Player ${id}`;
    const ball = BALLS.find((b) => b.id === look.ball)?.id ?? 'red';
    const power = POWER_IDS.find((p) => p === look.power) ?? 'powerball';
    this.seats.push({ id, name, ball, power, send, lastEmoji: 0, raced: 0 });
    if (this.isBooth) this.planRace();
    else this.host ||= id;
    this.tellRoom();
    return id;
  }

  leave(id: number): void {
    const i = this.seats.findIndex((s) => s.id === id);
    if (i < 0) return;
    this.seats.splice(i, 1);
    this.run?.remove(id);
    if (this.host === id) this.host = this.seats[0]?.id ?? 0;
    if (this.run?.players.length === 0) {
      this.run = null;
      this.screen?.({ t: 'over', results: [] });
    }
    if (this.isBooth) this.planRace();
    this.tellRoom();
  }

  /** From the big screen of a booth. */
  handleScreen(message: ClientMessage): void {
    if (message.t === 'hold') {
      // This comes from the network, so it can be anything.
      this.held = message.on === true;
      if (this.held) this.countdown = null;
      this.planRace();
    } else if (message.t === 'setup' && !this.run) {
      this.setup = checkSetup(message);
    } else return;
    this.tellRoom();
  }

  handle(id: number, message: ClientMessage): void {
    const seat = this.seats.find((s) => s.id === id);
    if (!seat) return;
    this.lastUsed = Date.now();
    const { run } = this;
    switch (message.t) {
      case 'setup':
        if (id !== this.host || run) return;
        this.setup = checkSetup(message);
        this.tellRoom();
        break;
      case 'start':
        if (id === this.host && !run) this.begin();
        break;
      case 'jump':
        if (Number.isFinite(message.angle)) run?.jump(id, Math.min(90, Math.max(0, message.angle)), message.dir === -1 ? -1 : 1);
        break;
      case 'double':
        if (run?.doubleJump(id, message.dir === -1 ? -1 : 1)) this.used.push([id, POWER_IDS.indexOf('double')]);
        break;
      case 'power':
        if (POWER_IDS.includes(message.id) && run?.use(id, message.id)) this.used.push([id, POWER_IDS.indexOf(message.id)]);
        break;
      case 'emoji':
        if (!Number.isInteger(message.n) || !EMOJIS[message.n] || Date.now() - seat.lastEmoji < EMOJI_GAP_MS) return;
        seat.lastEmoji = Date.now();
        if (this.isBooth && !run?.players.some((p) => p.id === id)) return;
        this.tell({ t: 'emoji', id, n: message.n });
    }
  }

  /** Moves the level on by one physics step. */
  step(): void {
    const { run } = this;
    if (!run) {
      if (this.countdown !== null && (this.countdown -= STEP) <= 0) this.begin();
      return;
    }
    run.step();
    this.steps++;
    for (const { id, run: own } of run.players) {
      for (const b of own.world.takeSmashed()) this.smashed.push([round(b.x), round(b.y)]);
      const hit = own.world.takeImpact();
      if (hit > HIT_SPEED) this.hits.set(id, Math.max(hit, this.hits.get(id) ?? 0));
    }
    if (this.steps % SNAPSHOT_STEPS === 0 || run.over) this.tell(this.snapshot(run));
    if (!run.over) return;
    const results = run.results();
    this.tell({ t: 'over', results });
    this.run = null;
    if (this.isBooth) this.endRace(results);
    this.tellRoom();
  }

  close(text: string): void {
    for (const { send } of this.seats) send({ t: 'error', text });
  }

  private begin(): void {
    const { level, place, mode } = this.setup;
    const racers = this.isBooth ? this.line.slice(0, MAX_PLAYERS) : this.seats;
    if (!racers.length) return;
    this.countdown = null;
    this.races++;
    for (const seat of racers) seat.raced = this.races;
    this.run = new PartyRun(LEVELS[place][level], SURFACES[place], mode, racers.map(({ id, power }) => ({ id, power })));
    this.steps = 0;
    this.lastBlocks = '';
    this.smashed = [];
    this.hits.clear();
    this.used = [];
    this.tell({ t: 'begin', room: this.info() });
    this.tell(this.snapshot(this.run));
    if (this.isBooth) this.tellRoom();
  }

  /** Whoever has waited longest is first. */
  private get line(): Seat[] {
    return [...this.seats].sort((a, b) => a.raced - b.raced || a.id - b.id);
  }

  /** Starts the countdown when someone is waiting, and shortens it as the line fills. */
  private planRace(): void {
    const waiting = this.seats.length;
    if (!waiting || this.held || this.run) {
      this.countdown = null;
      return;
    }
    const wait = waiting >= MAX_PLAYERS ? WAIT.full : waiting > 1 ? WAIT.some : WAIT.alone;
    this.countdown = Math.min(this.countdown ?? Infinity, wait);
  }

  /** Someone who never jumped has left their phone, so their place goes to the next person. */
  private endRace(results: PartyResult[]): void {
    for (const { id, jumps } of results) {
      if (jumps > 0) continue;
      const seat = this.seats.find((s) => s.id === id);
      seat?.send({ t: 'error', text: 'You did not jump, so your place in line went to the next person.' });
      if (seat) this.seats.splice(this.seats.indexOf(seat), 1);
    }
    this.countdown = this.seats.length ? BETWEEN_RACES : null;
    if (this.held) this.countdown = null;
  }

  private snapshot(run: PartyRun): ServerMessage {
    const blocks = (run.players[0]?.run.world.blocks ?? []).map((b): [number, number, number] => [round(b.x), round(b.y), round(b.angle)]);
    const blocksKey = JSON.stringify(blocks);
    const moved = blocksKey !== this.lastBlocks;
    this.lastBlocks = blocksKey;
    const { smashed, used } = this;
    const hits = [...this.hits].map(([id, speed]): [number, number] => [id, round(speed)]);
    this.smashed = [];
    this.used = [];
    this.hits.clear();
    return {
      t: 'snap', at: Math.round(this.steps * STEP * 1000), left: round(run.secondsLeft), turn: run.turnOf,
      balls: run.players.map(({ id, run: own, out }): BallState => {
        const { world } = own;
        const { x, y } = world.position;
        const v = world.velocity;
        const may = run.mayJump(id);
        const flags = (may && world.settled ? FLAG.settled : 0) | (may && world.canJump() ? FLAG.canJump : 0) | (world.touching ? FLAG.touching : 0)
          | (world.powerArmed ? FLAG.power : 0) | (world.bounceArmed ? FLAG.bounce : 0) | (out ? FLAG.gone : 0);
        return {
          id, x: round(x), y: round(y), r: round(world.rotation), vx: round(v.x), vy: round(v.y), flags, jumps: world.jumps, coins: own.taken.size,
          status: own.status === 'playing' ? 0 : own.status === 'won' ? 1 : 2, held: POWER_IDS.map((p) => own.count(p)), turns: run.turnsLeft(id),
        };
      }),
      coins: [...run.coins], powerups: [...run.powerups],
      ...(moved ? { blocks } : {}), ...(smashed.length ? { smashed } : {}), ...(hits.length ? { hits } : {}), ...(used.length ? { used } : {}),
    };
  }

  private info(): RoomInfo {
    return {
      ...this.setup, code: this.code, host: this.host,
      members: this.seats.map(({ id, name, ball }) => ({ id, name, ball })),
      playing: this.run?.players.map((p) => p.id) ?? [],
      ...(this.address ? { address: this.address } : {}),
      ...(this.isBooth ? { line: { ids: this.line.map((s) => s.id), startsIn: this.countdown === null ? null : round(this.countdown) } } : {}),
    };
  }

  tellRoom(): void {
    const room = this.info();
    this.screen?.({ t: 'room', you: 0, room });
    for (const { id, send } of this.seats) send({ t: 'room', you: id, room });
  }

  /** News about the level. At a booth it goes to the big screen and the players in the race. */
  private tell(message: ServerMessage): void {
    this.screen?.(message);
    const racing = this.isBooth ? this.run?.players.map((p) => p.id) ?? [] : null;
    for (const { id, send } of this.seats) if (!racing || racing.includes(id)) send(message);
  }
}

function checkSetup({ mode, level, place }: Setup): Setup {
  const stage = PLACES.find((p) => p.id === place)?.id ?? 'grass';
  return {
    mode: mode === 'turns' ? 'turns' : 'together',
    level: Number.isInteger(level) && LEVELS[stage][level] ? level : 0,
    place: stage,
  };
}
