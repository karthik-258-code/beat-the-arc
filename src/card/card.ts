import { cleanName } from '../sim/names';
import type { Vec } from '../sim/constants';
import type { Difficulty } from '../sim/preview';
import { BALLS, type BallId } from '../theme/balls';
import { PLACES, type PlaceId } from '../theme/places';

/** What a player takes home from one run. */
export type Card = {
  name: string;
  ball: BallId;
  place: PlaceId;
  /** Counted from zero. */
  level: number;
  difficulty: Difficulty;
  score: number;
  coins: number;
  jumps: number;
  seconds: number;
  perfect: number;
  combo: number;
  /** The place in a race, or 0 when it was not one. */
  race: number;
  /** The farthest jump, in meters, and its path. */
  distance: number;
  arc: Vec[];
  /** From 0 to 100, or null when no jump was rated, as in a race. */
  knowledge: number | null;
};

export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
/** The longest link our QR codes can hold. */
export const MAX_LINK = 106;
const MOST_POINTS = 14;
const FEWEST_POINTS = 4;
const VERSION = 2;
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** How many digits each number takes, in order. A digit holds 0 to 63. */
const WIDTHS = [1, 1, 1, 1, 1, 2, 1, 2, 2, 1, 1, 1, 1, 1, 2];
/** The first cards had no knowledge value, which is the last number. People may have saved links to them. */
const OLD_VERSION = 1;
const OLD_WIDTHS = WIDTHS.slice(0, -1);
const total = (widths: number[]) => widths.reduce((a, b) => a + b);
const HEAD = total(WIDTHS);

/**
 * The whole card is in the part of the address after the #, which browsers do not send to any server.
 * A long name leaves room for fewer points of the arc.
 */
export function cardLink(card: Card, origin: string): string {
  const start = `${origin}/?c#`;
  let name = card.name;
  const room = () => Math.floor((MAX_LINK - start.length - HEAD - pack(name).length) / 2);
  while (name && room() < FEWEST_POINTS) name = [...name].slice(0, -1).join('');
  return start + encode({ ...card, name }, Math.min(MOST_POINTS, room()));
}

function encode(card: Card, points: number): string {
  const arc = shape(thin(card.arc, points));
  const numbers = [
    VERSION, BALLS.findIndex((b) => b.id === card.ball), PLACES.findIndex((p) => p.id === card.place), card.level, DIFFICULTIES.indexOf(card.difficulty),
    card.score, card.coins, card.jumps, card.seconds * 10, card.perfect, card.combo, card.race, card.distance, arc.length,
    // Zero stands for no knowledge value.
    card.knowledge === null ? 0 : card.knowledge + 1,
  ];
  return numbers.map((n, i) => digits(n, WIDTHS[i])).join('') + arc.map((p) => digits(p.x, 1) + digits(p.y, 1)).join('') + pack(card.name);
}

/** Null when the text is not a card. Anyone can write such a link, so nothing in it is trusted. */
export function readCard(code: string): Card | null {
  const widths = DIGITS.indexOf(code[0]) === OLD_VERSION ? OLD_WIDTHS : WIDTHS;
  if (!/^[\w-]+$/.test(code) || code.length < total(widths)) return null;
  let at = 0;
  const take = (width: number) => {
    let n = 0;
    for (const digit of code.slice(at, (at += width))) n = n * 64 + DIGITS.indexOf(digit);
    return n;
  };
  const [version, ball, place, level, difficulty, score, coins, jumps, tenths, perfect, combo, race, distance, points, ratedKnowledge = 0] = widths.map(take);
  if ((version !== VERSION && version !== OLD_VERSION) || !BALLS[ball] || !PLACES[place] || !DIFFICULTIES[difficulty]) return null;
  if (ratedKnowledge > 101 || code.length < at + points * 2) return null;
  const arc = Array.from({ length: points }, () => ({ x: take(1), y: take(1) }));
  return {
    name: unpack(code.slice(at)), ball: BALLS[ball].id, place: PLACES[place].id, level, difficulty: DIFFICULTIES[difficulty],
    score, coins, jumps, seconds: tenths / 10, perfect, combo, race, distance, arc, knowledge: ratedKnowledge ? ratedKnowledge - 1 : null,
  };
}

export function cardTitle(card: Card): string {
  if (card.race === 1) return 'Race winner';
  if (card.combo >= 5) return 'Certified ball knower';
  if (card.combo >= 3) return 'Sharp shooter';
  if (card.jumps <= 3) return 'Long jumper';
  return card.coins >= 8 ? 'Coin hunter' : 'Star catcher';
}

/** The length of a path in whole meters. */
export const arcDistance = (path: Vec[]) => (path.length > 1 ? Math.round(Math.abs(path[path.length - 1].x - path[0].x)) : 0);

/** Evenly spaced points of a path, with both ends. */
function thin(path: Vec[], count: number): Vec[] {
  if (path.length <= count) return path;
  return Array.from({ length: count }, (_, i) => path[Math.round((i * (path.length - 1)) / (count - 1))]);
}

/** Moves and scales a path into a square of 0 to 63, keeping its shape. */
function shape(path: Vec[]): Vec[] {
  if (path.length < 2) return [];
  const xs = path.map((p) => p.x);
  const ys = path.map((p) => p.y);
  const [left, low] = [Math.min(...xs), Math.min(...ys)];
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - low) || 1;
  return path.map((p) => ({ x: ((p.x - left) / size) * 63, y: ((p.y - low) / size) * 63 }));
}

function digits(n: number, width: number): string {
  let left = Math.min(64 ** width - 1, Math.max(0, Math.round(n) || 0));
  let text = '';
  for (let i = 0; i < width; i++) {
    text = DIGITS[left % 64] + text;
    left = Math.floor(left / 64);
  }
  return text;
}

function pack(name: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(name))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unpack(text: string): string {
  try {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    return cleanName(new TextDecoder().decode(bytes)).trim();
  } catch {
    return '';
  }
}
