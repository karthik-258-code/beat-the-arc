import { LEVELS } from '../levels';
import {
  EMOJIS, FLAG, MAX_PLAYERS, POWER_IDS,
  type BallState, type ClientMessage, type Look, type Member, type RoomInfo, type ServerMessage, type Setup,
} from '../party/protocol';
import { cleanName } from '../sim/names';
import { STEP } from '../sim/constants';
import { PartyRun } from '../sim/party';
import type { PowerupId } from '../sim/powerups';
import { SURFACES } from '../sim/surface';
import { BALLS } from '../theme/balls';
import { PLACES } from '../theme/places';

export type Send = (message: ServerMessage) => void;
type Seat = Member & { power: PowerupId; send: Send; lastEmoji: number };

/** A snapshot goes out every this many steps: 30 each second. */
const SNAPSHOT_STEPS = 2;
const EMOJI_GAP_MS = 400;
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

  constructor(readonly code: string, private setup: Setup, private readonly address?: string) {
    this.setup = checkSetup(setup);
  }

  get empty(): boolean {
    return this.seats.length === 0;
  }

  get playing(): boolean {
    return this.run !== null;
  }

  /** Returns the new player's id, or null when the room is full. */
  join(look: Look, send: Send): number | null {
    if (this.seats.length >= MAX_PLAYERS) return null;
    this.lastUsed = Date.now();
    const id = this.nextId++;
    const name = cleanName(String(look.name)).trim() || `Player ${id}`;
    const ball = BALLS.find((b) => b.id === look.ball)?.id ?? 'red';
    const power = POWER_IDS.find((p) => p === look.power) ?? 'powerball';
    this.seats.push({ id, name, ball, power, send, lastEmoji: 0 });
    this.host ||= id;
    this.tellRoom();
    return id;
  }

  leave(id: number): void {
    const i = this.seats.findIndex((s) => s.id === id);
    if (i < 0) return;
    this.seats.splice(i, 1);
    this.run?.remove(id);
    if (this.host === id) this.host = this.seats[0]?.id ?? 0;
    if (this.run?.players.length === 0) this.run = null;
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
        this.tell({ t: 'emoji', id, n: message.n });
    }
  }

  /** Moves the level on by one physics step. */
  step(): void {
    const { run } = this;
    if (!run) return;
    run.step();
    this.steps++;
    for (const { id, run: own } of run.players) {
      for (const b of own.world.takeSmashed()) this.smashed.push([round(b.x), round(b.y)]);
      const hit = own.world.takeImpact();
      if (hit > HIT_SPEED) this.hits.set(id, Math.max(hit, this.hits.get(id) ?? 0));
    }
    if (this.steps % SNAPSHOT_STEPS === 0 || run.over) this.tell(this.snapshot(run));
    if (!run.over) return;
    this.run = null;
    this.tell({ t: 'over', results: run.results() });
    this.tellRoom();
  }

  close(text: string): void {
    this.tell({ t: 'error', text });
  }

  private begin(): void {
    const { level, place, mode } = this.setup;
    this.run = new PartyRun(LEVELS[place][level], SURFACES[place], mode, this.seats.map(({ id, power }) => ({ id, power })));
    this.steps = 0;
    this.lastBlocks = '';
    this.smashed = [];
    this.hits.clear();
    this.used = [];
    this.tell({ t: 'begin', room: this.info() });
    this.tell(this.snapshot(this.run));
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
    };
  }

  private tellRoom(): void {
    const room = this.info();
    for (const { id, send } of this.seats) send({ t: 'room', you: id, room });
  }

  private tell(message: ServerMessage): void {
    for (const { send } of this.seats) send(message);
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
