import type { Dir } from '../sim/constants';
import { MAX_PLAYERS, type PartyMode, type PartyResult } from '../sim/party';
import type { PowerupId } from '../sim/powerups';
import type { BallId } from '../theme/balls';
import type { PlaceId } from '../theme/places';

export { MAX_PLAYERS };
export const PARTY_PATH = '/party';
export const EMOJIS = ['😂', '😎', '👍', '🎉', '🔥', '😱', '😭', '😡'];
export const CODE_LENGTH = 4;
/** Letters that are easy to read out loud. No vowels, so a code never spells a word. */
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
/** Order of the power counts in a snapshot. */
export const POWER_IDS: PowerupId[] = ['powerball', 'double', 'superBounce', 'superSpeed', 'rewind'];

export type Look = { name: string; ball: BallId; power: PowerupId };
export type Setup = { mode: PartyMode; level: number; place: PlaceId };

export type ClientMessage =
  | ({ t: 'create' } & Look & Setup)
  /** Opens a race line for a booth. This device is the big screen and has no ball. */
  | ({ t: 'host' } & Setup)
  /** From the big screen: no race starts while someone plays there. */
  | { t: 'hold'; on: boolean }
  /** `line` is set by someone who scanned the code at a booth. */
  | ({ t: 'join'; code: string; line?: boolean } & Look)
  | ({ t: 'setup' } & Setup)
  | { t: 'start' }
  /** Going away on purpose. A host may be slow to report a closed connection. */
  | { t: 'leave' }
  | { t: 'jump'; angle: number; dir: Dir }
  | { t: 'double'; dir: Dir }
  | { t: 'power'; id: PowerupId }
  | { t: 'emoji'; n: number };

export type Member = { id: number; name: string; ball: BallId };
export type RoomInfo = Setup & {
  code: string; host: number; members: Member[];
  /** Ids of those in the level now. Someone who joins later waits for the next one. */
  playing: number[];
  /** Where other devices on this network find the game, when the host opened it as localhost. */
  address?: string;
  /** Set for a booth: everyone in line in order, and the seconds until the first of them race. */
  line?: { ids: number[]; startsIn: number | null };
};

/** Bits of `flags` in a ball. */
export const FLAG = { settled: 1, canJump: 2, touching: 4, power: 8, bounce: 16, gone: 32 };
export type BallState = {
  id: number; x: number; y: number; r: number; vx: number; vy: number;
  flags: number; jumps: number; coins: number;
  /** 0 playing, 1 reached the star, 2 out of time. */
  status: 0 | 1 | 2;
  /** How many of each power it holds, in the order of POWER_IDS. */
  held: number[];
  turns: number;
};
export type Snapshot = {
  t: 'snap';
  /** Server time in milliseconds since the level began. */
  at: number;
  left: number;
  turn: number | null;
  balls: BallState[];
  coins: number[];
  powerups: number[];
  /** x, y, angle. Left out when nothing moved. */
  blocks?: [number, number, number][];
  smashed?: [number, number][];
  /** Ball id and speed of each hard landing. */
  hits?: [number, number][];
  /** Ball id and place in POWER_IDS of each power that just worked. */
  used?: [number, number][];
};

export type ServerMessage =
  | { t: 'room'; you: number; room: RoomInfo }
  | { t: 'begin'; room: RoomInfo }
  | Snapshot
  | { t: 'emoji'; id: number; n: number }
  | { t: 'over'; results: PartyResult[] }
  | { t: 'error'; text: string };

export function cleanCode(text: string): string {
  return [...text.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).slice(0, CODE_LENGTH).join('');
}
