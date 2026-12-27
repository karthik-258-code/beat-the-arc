import { controls, keyLabel, type Action } from '../controls/Controls';
import { boardsHtml } from '../flow/boards';
import { LEVELS } from '../levels';
import type { Leaderboard } from '../sim/leaderboard';
import type { Difficulty } from '../sim/preview';
import type { Player } from '../sim/player';
import type { PowerupId } from '../sim/powerups';
import type { UpgradeId } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballById, BALLS, type BallId } from '../theme/balls';
import { drawBall } from '../theme/drawBall';
import { icon, POWER_ORDER, POWERUPS, UPGRADES } from '../theme/icons';
import { placeById, PLACES, type PlaceId } from '../theme/places';
import { Backdrop } from './Backdrop';

export type Side = 'left' | 'right';
export type GameChoice = {
  ball: BallId;
  place: PlaceId;
  difficulty: Difficulty;
  tutorial: boolean;
  level: number;
  /** The power every run starts with. */
  power: PowerupId;
  /** Screen edge for the power buttons. */
  side: Side;
};
type Tab = 'ball' | 'place' | 'powers' | 'upgrades' | 'controls';

const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'ball', name: 'Ball', icon: icon('M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M4 8c5 3 11 3 16 0M4 16c5-3 11-3 16 0') },
  { id: 'place', name: 'Place', icon: icon('M2 20 9 7l5 8 3-5 5 10z') },
  { id: 'powers', name: 'Powers', icon: icon('M13 2 5 14h6l-1 8 9-13h-6z') },
  { id: 'upgrades', name: 'Upgrades', icon: icon('M12 20V5M5 12l7-7 7 7') },
  { id: 'controls', name: 'Controls', icon: icon('M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8') },
];

/** The Controls tab, in groups. Powers use their own icons. */
const KEY_GROUPS: { name: string; keys: { id: Action; name: string; path: string; color?: string }[] }[] = [
  { name: 'Jump', keys: [{ id: 'left', name: 'Left', path: 'M20 12H4M10 6l-6 6 6 6' }, { id: 'right', name: 'Right', path: 'M4 12h16M14 6l6 6-6 6' }] },
  { name: 'Powers', keys: POWER_ORDER.map((id) => ({ id, name: POWERUPS[id].name, path: POWERUPS[id].path, color: POWERUPS[id].color })) },
  { name: 'Other', keys: [{ id: 'cancel', name: 'Cancel jump', path: 'M6 6l12 12M18 6 6 18' }, { id: 'sound', name: 'Sound', path: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6' }] },
];
const KEYS_HELP = 'Pick one, then press a new key';

const UNLOCKED_KEY = 'ball-game.unlocked.v1';
const SIDE_KEY = 'ball-game.side.v1';

const PATH_HELP: { id: Difficulty; name: string; note: string }[] = [
  { id: 'easy', name: 'Easy', note: 'Full path shown' },
  { id: 'medium', name: 'Medium', note: 'Half the path' },
  { id: 'hard', name: 'Hard', note: 'No path' },
];

/** Start page. The place styles the panels; the ball colors every button. */
export class Menu {
  private readonly root = document.createElement('div');
  private readonly backdrop: Backdrop;
  private readonly shelf: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly dialog: HTMLDialogElement;
  private tab: Tab = 'ball';
  private choice: GameChoice = {
    ball: 'red', place: 'grass', difficulty: 'easy', tutorial: false, level: 0, power: 'powerball', side: 'left',
  };
  private player: Player | null = null;
  private unlocked = 1;
  /** Waiting for a new key for this action. */
  private listening: Action | null = null;

  constructor(private readonly board: Leaderboard, private readonly onPlay: (choice: GameChoice) => void) {
    this.root.className = 'menu';
    this.root.innerHTML = `
      <canvas class="menu-scene" aria-hidden="true"></canvas>
      <div class="menu-top">
        <div class="menu-left">
          <button type="button" class="board-button">Leaderboard</button>
          <button type="button" class="sound-button"></button>
        </div>
        <span class="wallet">Coins <b>0</b></span>
        <button type="button" class="tutorial-button">Tutorial</button>
      </div>
      <button type="button" class="poke" aria-label="Bounce the ball"></button>
      <main class="shelf">
        <div class="tabs" role="tablist" aria-label="Get ready">
          ${TABS.map((t) => `<button type="button" role="tab" id="tab-${t.id}" data-tab="${t.id}" aria-controls="panel">${t.icon}<span>${t.name}</span></button>`).join('')}
        </div>
        <div class="panel" role="tabpanel" id="panel"></div>
        <button type="button" class="start">Start</button>
      </main>
      <dialog class="levels" aria-labelledby="levels-title">
        <form method="dialog">
          <h2 id="levels-title">Choose a level</h2>
          <div class="level-list">
            ${LEVELS.map((_, i) => `<button type="button" class="level" data-level="${i}"><b>${i + 1}</b><span></span></button>`).join('')}
          </div>
          <fieldset>
            <legend>Aim help</legend>
            ${PATH_HELP.map((d) => `<label><input type="radio" name="difficulty" value="${d.id}" ${d.id === 'easy' ? 'checked' : ''}><span><b>${d.name}</b>${d.note}</span></label>`).join('')}
          </fieldset>
          <p class="level-note" aria-live="polite"></p>
          <div class="level-actions">
            <button type="submit" class="back" value="back">Back</button>
            <button type="submit" class="play" value="play" autofocus>Play level 1</button>
          </div>
        </form>
      </dialog>
      <dialog class="levels board-dialog" aria-labelledby="board-title">
        <form method="dialog">
          <h2 id="board-title">Leaderboard</h2>
          <div class="board-levels" role="group" aria-label="Level">
            ${LEVELS.map((_, i) => `<button type="button" class="back" data-board="${i}">Level ${i + 1}</button>`).join('')}
          </div>
          <div class="board-body"></div>
          <div class="level-actions">
            <button type="submit" class="back">Back</button>
            <button type="button" class="back second-screen">Open on second screen</button>
          </div>
        </form>
      </dialog>`;
    document.body.append(this.root);

    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    this.shelf = find('.shelf');
    this.panel = find('.panel');
    this.dialog = find('.levels');
    this.backdrop = new Backdrop(find('.menu-scene') as unknown as HTMLCanvasElement, placeById('grass'), ballById('red'));

    sound.bind(find<HTMLButtonElement>('.sound-button'));
    find('.start').addEventListener('click', () => this.chooseLevel());
    find('.tutorial-button').addEventListener('click', () => this.play(true));
    find('.board-button').addEventListener('click', () => {
      this.board.reload();
      this.showBoard(this.choice.level);
      find<HTMLDialogElement>('.board-dialog').showModal();
    });
    find('.board-levels').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-board]');
      if (button) this.showBoard(Number(button.dataset.board));
    });
    find('.second-screen').addEventListener('click', () => window.open('?board', 'ball-board', 'popup,width=1280,height=720'));
    find('.level-list').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
      if (button) this.pickLevel(Number(button.dataset.level));
    });
    find('.poke').addEventListener('click', () => this.backdrop.bounce());
    this.dialog.addEventListener('close', () => {
      if (this.dialog.returnValue === 'play') this.play(false);
    });
    // Tapping outside the box closes it.
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close('back');
    });

    const tabs = [...this.root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    for (const button of tabs) {
      button.addEventListener('click', () => this.openTab(button.dataset.tab as Tab));
      button.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        const next = tabs[(tabs.indexOf(button) + step + tabs.length) % tabs.length];
        this.openTab(next.dataset.tab as Tab);
        next.focus();
      });
    }
    this.panel.addEventListener('click', (event) => {
      const { pick, side, buy, key, reset } = (event.target as HTMLElement).closest<HTMLElement>('button')?.dataset ?? {};
      if (key) {
        this.listenFor(this.listening === key ? null : (key as Action));
      } else if (reset !== undefined) {
        controls.reset();
        this.listening = null;
        this.showKeys('Starting keys are back');
        this.panel.querySelector<HTMLElement>('[data-reset]')!.focus();
      } else if (pick) {
        if (this.tab === 'ball') this.choice.ball = pick as BallId;
        else if (this.tab === 'place') this.choice.place = pick as PlaceId;
        else this.choice.power = pick as PowerupId;
        this.applyTheme();
      } else if (side) {
        this.choice.side = side as Side;
        store(SIDE_KEY, side);
        this.markPicked();
      } else if (buy && this.player?.buy(buy as UpgradeId)) {
        this.showWallet();
        sound.play('buy');
      }
    });

    this.root.addEventListener('click', (event) => {
      if (this.listening && !(event.target as HTMLElement).closest('[data-key]')) this.listenFor(null);
    });
    // First in line, so the new key does nothing else, such as moving between tabs.
    addEventListener('keydown', (event) => this.takeKey(event), true);

    const resized = new ResizeObserver(() => this.layout());
    resized.observe(this.root);
    resized.observe(this.shelf);
    this.unlocked = Math.min(LEVELS.length, Math.max(1, Number(stored(UNLOCKED_KEY)) || 1));
    if (stored(SIDE_KEY) === 'right') this.choice.side = 'right';
    this.openTab('ball');
    this.applyTheme();
    this.show();
  }

  show(): void {
    this.root.hidden = false;
    sound.setPlace(this.choice.place);
    this.showWallet();
    this.layout();
    this.backdrop.start();
  }

  hide(): void {
    // An open dialog would keep blocking the page, even hidden.
    for (const dialog of this.root.querySelectorAll('dialog')) if (dialog.open) dialog.close('back');
    if (this.listening) this.listenFor(null);
    this.root.hidden = true;
    this.backdrop.stop();
  }

  get shown(): boolean {
    return !this.root.hidden;
  }

  /** How many levels can be played. */
  get openLevels(): number {
    return this.unlocked;
  }

  setPlayer(player: Player): void {
    this.player = player;
    this.showWallet();
  }

  /** Opens levels up to this many, and keeps them open on this computer. */
  unlock(levels: number): void {
    if (levels <= this.unlocked) return;
    this.unlocked = Math.min(levels, LEVELS.length);
    store(UNLOCKED_KEY, String(this.unlocked));
  }

  private showBoard(level: number): void {
    this.root.querySelector('.board-body')!.innerHTML = boardsHtml(this.board, level);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-board]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.board) === level));
    }
  }

  /** Coins, and what they can buy. */
  private showWallet(): void {
    const { player } = this;
    if (!player) return;
    this.root.querySelector('.wallet b')!.textContent = String(player.coins);
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>('[data-buy]')) {
      const id = button.dataset.buy as UpgradeId;
      const price = player.price(id);
      // Kept focusable, so the keyboard does not lose its place after buying.
      button.setAttribute('aria-disabled', String(price === null || price > player.coins));
      button.querySelector('.price')!.textContent = price === null ? 'Full' : `${price} coins`;
      const pips = button.querySelector('.pips')!;
      pips.setAttribute('aria-label', `Step ${player.upgrades[id]} of 3`);
      pips.querySelectorAll('i').forEach((pip, i) => pip.toggleAttribute('data-on', i < player.upgrades[id]));
    }
  }

  private pickLevel(level: number): void {
    this.choice.level = level;
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-level]')) {
      const n = Number(button.dataset.level);
      const locked = n >= this.unlocked;
      button.disabled = locked;
      button.setAttribute('aria-pressed', String(n === level));
      button.querySelector('span')!.textContent = locked ? 'Locked' : '';
    }
    this.dialog.querySelector('.play')!.textContent = `Play level ${level + 1}`;
    this.dialog.querySelector('.level-note')!.textContent =
      this.unlocked < LEVELS.length ? `Finish level ${this.unlocked} to open level ${this.unlocked + 1}.` : '';
  }

  chooseLevel(): void {
    this.dialog.returnValue = '';
    this.pickLevel(this.choice.level);
    this.dialog.showModal();
  }

  private play(tutorial: boolean): void {
    const picked = this.dialog.querySelector<HTMLInputElement>('input[name=difficulty]:checked')!;
    this.choice.difficulty = tutorial ? 'easy' : (picked.value as Difficulty);
    this.hide();
    this.onPlay({ ...this.choice, tutorial });
  }

  private layout(): void {
    if (this.root.hidden) return;
    const { clientWidth, clientHeight } = this.root;
    this.backdrop.layout(clientWidth, clientHeight, this.shelf.offsetTop - 8);
    const { x, y, r } = this.backdrop.ballBox;
    this.root.querySelector<HTMLElement>('.poke')!.style.cssText =
      `left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px`;
  }

  private listenFor(action: Action | null): void {
    this.listening = action;
    this.showKeys(action ? 'Press a key, or Esc to stop' : KEYS_HELP);
    if (action) this.panel.querySelector<HTMLElement>(`[data-key=${action}]`)!.focus();
  }

  private takeKey(event: KeyboardEvent): void {
    const action = this.listening;
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    // Letting go of Space or Enter would press the focused button again.
    addEventListener('keyup', (up) => up.preventDefault(), { capture: true, once: true });
    if (event.code === 'Escape' && action !== 'cancel') {
      this.listenFor(null);
      return;
    }
    const before = controls.actionFor(event.code);
    const result = controls.set(action, event.code);
    if (result === 'refused') {
      this.showKeys(keyLabel(event.code) ? 'That key is in use. Try another' : 'That key cannot be used. Try another');
    } else {
      this.listening = null;
      const other = result === 'swapped' ? KEY_GROUPS.flatMap((g) => g.keys).find((k) => k.id === before) : null;
      this.showKeys(other ? `Swapped with ${other.name}` : 'Saved');
      sound.play('click', { gain: 0.5 });
    }
    this.panel.querySelector<HTMLElement>(`[data-key=${action}]`)!.focus();
  }

  private showKeys(note = KEYS_HELP): void {
    if (this.tab !== 'controls') return;
    const cap = ({ id, name, path, color }: (typeof KEY_GROUPS)[number]['keys'][number]) => {
      const on = this.listening === id;
      const label = controls.label(id);
      return `<button type="button" class="key-card" data-key="${id}" aria-pressed="${on}" aria-label="${name}: ${on ? 'press a key' : label}">
        <kbd${label.length > 2 ? ' class="long"' : ''}>${on ? '?' : label}</kbd>
        <span><i${color ? ` style="--power:${color}"` : ''}>${icon(path, 16)}</i>${name}</span></button>`;
    };
    // Kept in place, so a screen reader hears the note change.
    if (!this.panel.querySelector('.key-groups')) {
      this.panel.innerHTML = `<div class="key-groups"></div>
        <div class="key-help"><p aria-live="polite"></p><button type="button" data-reset>Reset keys</button></div>`;
    }
    this.panel.querySelector('.key-groups')!.innerHTML = KEY_GROUPS
      .map((g) => `<div role="group" aria-label="${g.name}" style="--n:${g.keys.length}">${g.keys.map(cap).join('')}</div>`).join('');
    this.panel.querySelector('.key-help p')!.textContent = note;
  }

  private openTab(tab: Tab): void {
    this.tab = tab;
    this.listening = null;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[role=tab]')) {
      const open = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(open));
      button.tabIndex = open ? 0 : -1;
    }
    this.panel.setAttribute('aria-labelledby', `tab-${tab}`);
    this.panel.dataset.tab = tab;
    this.panel.innerHTML =
      tab === 'ball'
        ? BALLS.map((b) => `<button type="button" class="card" data-pick="${b.id}"><canvas width="144" height="144"></canvas><span>${b.name}</span></button>`).join('')
        : tab === 'place'
          ? PLACES.map((p) => `<button type="button" class="card place" data-pick="${p.id}" style="--ground:${p.ground};--edge:${p.edge}"><i class="view" style="background-image:url('${p.art}')" aria-hidden="true"></i><span>${p.name}</span></button>`).join('')
          : tab === 'powers'
            ? POWER_ORDER.map((id) => {
                const p = POWERUPS[id];
                return `<button type="button" class="card power" data-pick="${id}"><i style="--power:${p.color}">${icon(p.path)}</i><kbd>${controls.label(id)}</kbd><b>${p.name}</b><span>${p.effect}</span></button>`;
              }).join('') +
              `<div class="side-choice" role="group" aria-label="Side for power buttons"><span>Button side</span>
                <div><button type="button" data-side="left">Left</button><button type="button" data-side="right">Right</button></div></div>`
            : tab === 'controls' ? '' : UPGRADES.map((u) => `<button type="button" class="card upgrade" data-buy="${u.id}">${icon(u.path)}<b>${u.name}</b><span class="effect">${u.effect}</span><span class="pips" role="img"><i></i><i></i><i></i></span><span class="price"></span></button>`).join('');
    this.showKeys();
    this.showWallet();
    if (tab === 'ball') {
      this.panel.querySelectorAll('canvas').forEach((canvas, i) => {
        const c = canvas.getContext('2d')!;
        c.translate(72, 72);
        drawBall(c, 68, BALLS[i], -0.35);
      });
    }
    this.markPicked();
  }

  private markPicked(): void {
    for (const card of this.panel.querySelectorAll<HTMLButtonElement>('[data-pick]')) {
      const picked = card.dataset.pick === { ball: this.choice.ball, place: this.choice.place, powers: this.choice.power, upgrades: '', controls: '' }[this.tab];
      card.setAttribute('aria-pressed', String(picked));
    }
    for (const button of this.panel.querySelectorAll<HTMLElement>('button[data-side]')) {
      button.setAttribute('aria-pressed', String(button.dataset.side === this.choice.side));
    }
  }

  private applyTheme(): void {
    const ball = ballById(this.choice.ball);
    const place = placeById(this.choice.place);
    const html = document.documentElement;
    html.dataset.place = place.id;
    html.style.setProperty('--ball', ball.main);
    html.style.setProperty('--ball-light', ball.light);
    html.style.setProperty('--ball-dark', ball.dark);
    html.style.setProperty('--ball-ink', ball.ink);
    this.backdrop.setBall(ball);
    this.backdrop.setPlace(place);
    sound.setPlace(place.id);
    this.markPicked();
  }
}

/** Storage can be blocked. Then choices last until the page closes. */
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the choice still works for this visit.
  }
}
