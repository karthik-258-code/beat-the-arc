import type { StoreLike } from '../sim/leaderboard';
import type { PowerupId } from '../sim/powerups';

export type Action = 'left' | 'right' | 'cancel' | 'sound' | PowerupId;
export type Keys = Record<Action, string>;

const STORE_KEY = 'ball-game.keys.v1';

/** Keys are stored by their place on the keyboard, so they work in any language. */
const DEFAULTS: Keys = {
  left: 'KeyA', right: 'KeyD',
  powerball: 'Digit1', double: 'Digit2', rewind: 'Digit3', superBounce: 'Digit4', superSpeed: 'Digit5',
  cancel: 'Escape', sound: 'KeyM',
};
/** Whole sets of keys to pick from. */
export const LAYOUTS: { id: string; name: string; about: string; keys: Keys }[] = [
  { id: 'numbers', name: 'Number keys', about: 'Letters jump, numbers use powers', keys: DEFAULTS },
  {
    id: 'wasd', name: 'Around WASD', about: 'Everything under one hand',
    // Up is another jump, down is a bounce, and back is on the left.
    keys: { left: 'KeyA', right: 'KeyD', double: 'KeyW', superBounce: 'KeyS', rewind: 'KeyQ', powerball: 'KeyE', superSpeed: 'KeyC', cancel: 'KeyX', sound: 'KeyM' },
  },
  {
    id: 'arrows', name: 'Two hands', about: 'Arrows jump, letters use powers',
    keys: { left: 'ArrowLeft', right: 'ArrowRight', double: 'KeyW', superBounce: 'KeyS', rewind: 'KeyQ', powerball: 'KeyE', superSpeed: 'KeyD', cancel: 'Space', sound: 'KeyM' },
  },
];
export const ACTIONS = Object.keys(DEFAULTS) as Action[];

/** These keep working after a change, unless the player gives the key another job. */
const ALWAYS: Partial<Record<string, Action>> = { ArrowLeft: 'left', ArrowRight: 'right', Escape: 'cancel' };

const NAMES: Partial<Record<string, string>> = {
  Escape: 'Esc', Space: 'Space', Enter: 'Enter', Backspace: 'Back', ShiftLeft: 'L Shift', ShiftRight: 'R Shift',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
};

/** Null for keys the browser or computer needs, such as Tab, Ctrl and F5. */
export function keyLabel(code: string): string | null {
  return /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1] ?? NAMES[code] ?? null;
}

/** The number pad counts as the number row. */
const plain = (code: string) => code.replace(/^Numpad(?=\d$)/, 'Digit');

/** Which key does what. Every action has one key, and no key has two actions. */
export class Controls {
  private keys: Keys;

  constructor(private readonly store: StoreLike) {
    this.keys = this.load() ?? { ...DEFAULTS };
  }

  actionFor(code: string): Action | null {
    const key = plain(code);
    return ACTIONS.find((a) => this.keys[a] === key) ?? ALWAYS[key] ?? null;
  }

  label(action: Action): string {
    return keyLabel(this.keys[action])!;
  }

  /** A key that is in use trades places with the action's old key. */
  set(action: Action, code: string): 'set' | 'swapped' | 'refused' {
    const key = plain(code);
    if (keyLabel(key) === null || (key === 'Escape' && action !== 'cancel')) return 'refused';
    const other = ACTIONS.find((a) => a !== action && this.keys[a] === key);
    const old = this.keys[action];
    if (other && old === 'Escape') return 'refused';
    if (other) this.keys[other] = old;
    this.keys[action] = key;
    this.save();
    return other ? 'swapped' : 'set';
  }

  /** Changes all keys to one of the sets. */
  use(layout: string): void {
    this.keys = { ...LAYOUTS.find((l) => l.id === layout)!.keys };
    this.save();
  }

  /** The set in use, or null when the player has made their own. */
  get layout(): string | null {
    return LAYOUTS.find((l) => ACTIONS.every((a) => l.keys[a] === this.keys[a]))?.id ?? null;
  }

  reset(): void {
    this.keys = { ...DEFAULTS };
    this.save();
  }

  private load(): Keys | null {
    try {
      const saved = JSON.parse(this.store.getItem(STORE_KEY) ?? 'null') as Partial<Keys> | null;
      const codes = ACTIONS.map((a) => saved?.[a]);
      const good = codes.every((c) => typeof c === 'string' && keyLabel(c) !== null) && new Set(codes).size === ACTIONS.length
        && ACTIONS.every((a) => a === 'cancel' || saved![a] !== 'Escape');
      return good ? (Object.fromEntries(ACTIONS.map((a, i) => [a, codes[i]])) as Keys) : null;
    } catch {
      return null;
    }
  }

  private save(): void {
    try {
      this.store.setItem(STORE_KEY, JSON.stringify(this.keys));
    } catch {
      // Storage is blocked: the keys still work for this visit.
    }
  }
}

/** The keys of the player on this computer. Reaching for localStorage can itself fail, so do it on each use. */
export const controls = new Controls({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
});
