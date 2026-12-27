import { controls, keyLabel, type Action } from '../controls/Controls';
import { boardsHtml } from '../flow/boards';
import { LEVELS } from '../levels';
import type { Leaderboard } from '../sim/leaderboard';
import type { Difficulty } from '../sim/preview';
import type { Owned } from '../sim/owned';
import type { Player } from '../sim/player';
import type { PowerupId } from '../sim/powerups';
import type { UpgradeId } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballById, BALLS, type BallId } from '../theme/balls';
import { ballLight, ballSkin } from '../theme/ballArt';
import { icon, POWER_ORDER, POWERUPS, UPGRADES } from '../theme/icons';
import { bookPic, coin, flagPic, gearPic, lockPic, powerPic, trophyPic, upgradePic } from '../theme/pictures';
import { modeById, MODES, type GameMode } from '../theme/modes';
import { placeById, PLACES, type PlaceId } from '../theme/places';
import { Backdrop } from './Backdrop';

export type Side = 'left' | 'right';
export type GameChoice = {
  mode: GameMode;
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
type Tab = 'mode' | 'place' | 'ball' | 'power' | 'upgrades';
/** Tabs with one big picture at a time. */
type Reel = Exclude<Tab, 'upgrades'>;

const TABS: { id: Tab; name: string }[] = [
  { id: 'mode', name: 'Mode' }, { id: 'place', name: 'Stage' }, { id: 'ball', name: 'Ball' }, { id: 'power', name: 'Power' }, { id: 'upgrades', name: 'Upgrades' },
];
const REELS: Record<Reel, { id: string; name: string; price: number }[]> = {
  mode: MODES,
  place: PLACES,
  ball: BALLS,
  power: POWER_ORDER.map((id) => ({ id, name: POWERUPS[id].name, price: 0 })),
};
/** A sideways drag this long moves to the next picture. */
const SWIPE = 40;

/** Keys in the settings, in groups. Powers use their own icons. */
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

/** Start page. Pick by moving through big pictures. The stage fills the background; the ball colors the Start button. */
export class Menu {
  private readonly root = document.createElement('div');
  private readonly backdrop: Backdrop;
  private readonly reel: HTMLElement;
  private readonly dialog: HTMLDialogElement;
  private readonly settings: HTMLDialogElement;
  private tab: Tab = 'ball';
  /** The picture in the middle of each tab. It may still be locked, unlike the choice. */
  private readonly at: Record<Reel, number> = { mode: 0, place: 0, ball: 0, power: 0 };
  private choice: GameChoice = {
    mode: 'story', ball: 'red', place: 'grass', difficulty: 'easy', tutorial: false, level: 0, power: 'powerball', side: 'left',
  };
  private player: Player | null = null;
  private unlocked = 1;
  /** Waiting for a new key for this action. */
  private listening: Action | null = null;

  constructor(private readonly board: Leaderboard, private readonly owned: Owned, private readonly onPlay: (choice: GameChoice) => void, private readonly onParty: (choice: GameChoice) => void) {
    this.root.className = 'menu';
    this.root.innerHTML = `
      <canvas class="menu-scene" aria-hidden="true"></canvas>
      <header class="menu-top">
        <span class="wallet" role="img">${coin()}<b>0</b></span>
        <div>
          <button type="button" class="board-button">${trophyPic()}<span>Scores</span></button>
          <button type="button" class="tutorial-button">${bookPic()}<span>Tutorial</span></button>
          <button type="button" class="sound-button"></button>
          <button type="button" class="settings-button">${gearPic()}<span>Settings</span></button>
        </div>
      </header>
      <main>
        <div class="stage-area">
          <div class="reel"></div>
          <button type="button" class="step back-step" data-step="-1" aria-label="Previous">${icon('M15 4 7 12l8 8', 40)}</button>
          <button type="button" class="step next-step" data-step="1" aria-label="Next">${icon('M9 4l8 8-8 8', 40)}</button>
          <p class="sr" aria-live="polite"></p>
        </div>
        <div class="shelf">
          <div class="tabs" role="group" aria-label="Get ready">
            ${TABS.map((t) => `<button type="button" data-tab="${t.id}"><span class="tab-art"></span><b>${t.name}</b></button>`).join('')}
          </div>
          <button type="button" class="start">${flagPic()}<b>Start</b></button>
        </div>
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
      </dialog>
      <dialog class="levels settings" aria-labelledby="settings-title">
        <form method="dialog">
          <h2 id="settings-title">Settings</h2>
          <div class="side-choice" role="group" aria-label="Side for power buttons"><span>Power buttons on the</span>
            <button type="button" data-side="left">Left</button><button type="button" data-side="right">Right</button></div>
          <section class="keys" aria-label="Keys"></section>
          <div class="level-actions"><button type="submit" class="play">Done</button></div>
        </form>
      </dialog>`;
    document.body.append(this.root);

    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    this.reel = find('.reel');
    this.dialog = find('.levels');
    this.backdrop = new Backdrop(find('.menu-scene') as unknown as HTMLCanvasElement, placeById('grass'));
    this.settings = find('.settings');

    sound.bind(find<HTMLButtonElement>('.sound-button'));
    find('.start').addEventListener('click', () => {
      // A locked picture in the middle cannot be played, so go back to the last one owned.
      this.settle();
      if (this.choice.mode === 'story') this.chooseLevel();
      else this.onParty({ ...this.choice });
    });
    find('.settings-button').addEventListener('click', () => {
      this.listening = null;
      this.showKeys();
      this.markSide();
      this.settings.showModal();
    });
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
    this.dialog.addEventListener('close', () => {
      if (this.dialog.returnValue === 'play') this.play(false);
    });
    // Tapping outside the box closes it.
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close('back');
    });

    find('.tabs').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (button) this.openTab(button.dataset.tab as Tab);
    });
    this.settings.addEventListener('click', (event) => {
      const { side, key, reset } = (event.target as HTMLElement).closest<HTMLElement>('button')?.dataset ?? {};
      if (key) {
        this.listenFor(this.listening === key ? null : (key as Action));
        return;
      }
      if (side) {
        this.choice.side = side as Side;
        store(SIDE_KEY, side);
        this.markSide();
      }
      if (reset !== undefined) controls.reset();
      if (this.listening || reset !== undefined) {
        this.listening = null;
        this.showKeys(reset !== undefined ? 'Starting keys are back' : KEYS_HELP);
      }
    });
    this.addReelInput(find('.stage-area'));
    // First in line, so the new key does nothing else, such as closing the window.
    addEventListener('keydown', (event) => this.takeKey(event), true);

    new ResizeObserver(() => this.layout()).observe(this.root);
    this.unlocked = Math.min(LEVELS.length, Math.max(1, Number(stored(UNLOCKED_KEY)) || 1));
    if (stored(SIDE_KEY) === 'right') this.choice.side = 'right';
    this.openTab('ball');
    this.show();
    this.prepareBalls();
  }

  show(): void {
    this.root.hidden = false;
    this.settle();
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

  /** Someone new: nothing earned, bought or chosen from what the last player bought. */
  newPlayer(player: Player): void {
    this.owned.clear();
    for (const tab of ['ball', 'place'] as const) {
      if (!this.owned.has(REELS[tab].find((item) => item.id === this.choice[tab])!)) Object.assign(this.choice, { [tab]: REELS[tab][0].id });
    }
    this.choice.mode = 'story';
    this.setPlayer(player);
  }

  /** What is chosen now, for joining a room from a link. */
  get chosen(): GameChoice {
    return { ...this.choice };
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
    this.root.querySelector('.wallet')!.setAttribute('aria-label', `${player.coins} coins`);
    this.showDeals();
    for (const button of this.reel.querySelectorAll<HTMLButtonElement>('[data-buy]')) {
      const id = button.dataset.buy as UpgradeId;
      const price = player.price(id);
      // Kept focusable, so the keyboard does not lose its place after buying.
      button.setAttribute('aria-disabled', String(price === null || price > player.coins));
      button.querySelector('.price')!.innerHTML = price === null ? 'Full' : `${price} ${coin()}`;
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
    this.backdrop.layout(clientWidth, clientHeight);
  }

  private listenFor(action: Action | null): void {
    this.listening = action;
    this.showKeys(action ? 'Press a key, or Esc to stop' : KEYS_HELP);
    if (action) this.settings.querySelector<HTMLElement>(`[data-key=${action}]`)!.focus();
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
    this.settings.querySelector<HTMLElement>(`[data-key=${action}]`)!.focus();
  }

  private showKeys(note = KEYS_HELP): void {
    const panel = this.settings.querySelector('.keys')!;
    const cap = ({ id, name, path, color }: (typeof KEY_GROUPS)[number]['keys'][number]) => {
      const on = this.listening === id;
      const label = controls.label(id);
      return `<button type="button" class="key-card" data-key="${id}" aria-pressed="${on}" aria-label="${name}: ${on ? 'press a key' : label}">
        <kbd${label.length > 2 ? ' class="long"' : ''}>${on ? '?' : label}</kbd>
        <span><i${color ? ` style="--power:${color}"` : ''}>${icon(path, 16)}</i>${name}</span></button>`;
    };
    // Kept in place, so a screen reader hears the note change.
    if (!panel.querySelector('.key-groups')) {
      panel.innerHTML = `<div class="key-groups"></div>
        <div class="key-help"><p aria-live="polite"></p><button type="button" data-reset>Reset keys</button></div>`;
    }
    panel.querySelector('.key-groups')!.innerHTML = KEY_GROUPS
      .map((g) => `<div role="group" aria-label="${g.name}" style="--n:${g.keys.length}">${g.keys.map(cap).join('')}</div>`).join('');
    panel.querySelector('.key-help p')!.textContent = note;
  }

  private openTab(tab: Tab): void {
    // While the old pictures are still there, so they are never matched to the new tab's items.
    this.settle();
    this.tab = tab;
    for (const button of this.root.querySelectorAll<HTMLElement>('.tabs [data-tab]')) {
      button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    }
    this.reel.dataset.tab = tab;
    this.root.querySelectorAll<HTMLElement>('.step').forEach((button) => (button.hidden = tab === 'upgrades'));
    this.reel.innerHTML = tab === 'upgrades'
      ? UPGRADES.map((u) => `<button type="button" class="part" data-buy="${u.id}"><span class="part-art">${upgradePic[u.id]()}</span>
          <b>${u.name}</b><span class="effect">${u.effect}</span><span class="pips" role="img"><i></i><i></i><i></i></span><span class="price"></span></button>`).join('')
      : REELS[tab].map((item, i) => `<article class="slide" data-i="${i}">
          <button type="button" class="view" aria-label="${item.name}">${this.slideArt(tab, item.id)}</button>
          <footer><b>${item.name}</b><span class="deal"></span></footer></article>`).join('');
    this.paintBalls(this.reel);
    this.placeSlides();
    this.showWallet();
  }

  private slideArt(tab: Reel, id: string): string {
    if (tab === 'place') return `<img src="${placeById(id as PlaceId).art}" alt="" draggable="false"><i class="ground"></i>`;
    if (tab === 'mode') {
      const { pic, note } = modeById(id as GameMode);
      return `<span class="power-art">${pic}</span><span class="effect">${note}</span>`;
    }
    if (tab === 'power') return `<span class="power-art">${powerPic[id as PowerupId]()}</span><span class="effect">${POWERUPS[id as PowerupId].effect}</span>`;
    return `<img class="behind" src="${PLACES[this.at.place].art}" alt="" draggable="false"><i class="ground"></i><span class="ball" data-ball="${id}"></span>`;
  }

  /** The skin and the light are separate, so a ball can roll while its light stays still. */
  private paintBalls(where: Element): void {
    for (const span of where.querySelectorAll<HTMLElement>('[data-ball]')) {
      span.replaceChildren(...[ballSkin, ballLight].map((art) => {
        const picture = art(span.dataset.ball as BallId);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = picture.width;
        canvas.getContext('2d')!.drawImage(picture, 0, 0);
        return canvas;
      }));
    }
  }

  /** Paints the other balls a little at a time, so opening their tab does not stutter. */
  private prepareBalls(): void {
    const left = BALLS.map((b) => b.id);
    const next = () => {
      const id = left.shift();
      if (!id) return;
      ballSkin(id);
      ballLight(id);
      setTimeout(next, 60);
    };
    setTimeout(next, 300);
  }

  private addReelInput(area: HTMLElement): void {
    let from: number | null = null;
    let swiped = false;
    area.addEventListener('pointerdown', (event) => {
      from = event.clientX;
      swiped = false;
    });
    addEventListener('pointerup', (event) => {
      if (from === null) return;
      const moved = event.clientX - from;
      from = null;
      if (Math.abs(moved) < SWIPE) return;
      swiped = true;
      this.step(moved < 0 ? 1 : -1);
    });
    area.addEventListener('click', (event) => {
      // The click that ends a swipe is not a press.
      if (swiped) {
        swiped = false;
        return;
      }
      const target = event.target as HTMLElement;
      const button = target.closest<HTMLElement>('button');
      const slide = target.closest<HTMLElement>('.slide');
      if (button?.dataset.step) this.step(Number(button.dataset.step));
      else if (button?.dataset.buy) {
        if (!this.player?.buy(button.dataset.buy as UpgradeId)) return;
        this.showWallet();
        sound.play('buy');
      } else if (slide && this.tab !== 'upgrades') {
        const i = Number(slide.dataset.i);
        if (i !== this.at[this.tab]) this.goTo(i);
        else if (button?.classList.contains('get')) this.get();
        else slide.querySelector('.ball')?.animate([{ translate: '0 0' }, { translate: '0 -34%', easing: 'ease-in' }, { translate: '0 0' }, { translate: '0 -9%', easing: 'ease-in' }, { translate: '0 0' }], { duration: 750, easing: 'ease-out' });
      }
    });
    // The jump keys also move through the pictures, and Enter starts.
    addEventListener('keydown', (event) => {
      if (this.root.hidden || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || this.root.querySelector('dialog[open]')) return;
      const action = controls.actionFor(event.code);
      if (action === 'left' || action === 'right') this.step(action === 'left' ? -1 : 1);
      else if (event.code === 'Enter' && !event.repeat && (document.activeElement === document.body || !document.activeElement)) {
        event.preventDefault();
        this.root.querySelector<HTMLElement>('.start')!.click();
      }
    });
  }

  private step(by: number): void {
    if (this.tab !== 'upgrades') this.goTo(this.at[this.tab] + by);
  }

  private goTo(i: number): void {
    const tab = this.tab as Reel;
    if (i < 0 || i >= REELS[tab].length || i === this.at[tab]) return;
    this.at[tab] = i;
    this.takeIfOwned();
    this.placeSlides();
    this.applyTheme();
    sound.play('click', { gain: 0.35 });
    this.root.querySelector('p[aria-live]')!.textContent = REELS[tab][i].name;
  }

  /** The picture in the middle becomes the choice once it is owned. */
  private takeIfOwned(): void {
    const tab = this.tab as Reel;
    const item = REELS[tab][this.at[tab]];
    if (this.owned.has(item)) Object.assign(this.choice, { [tab]: item.id });
  }

  private get(): void {
    const item = REELS[this.tab as Reel][this.at[this.tab as Reel]];
    if (this.owned.has(item) || !this.player?.pay(item.price)) return;
    this.owned.add(item.id);
    this.takeIfOwned();
    this.showWallet();
    this.applyTheme();
    sound.play('buy');
    const slide = this.reel.querySelector('.slide[data-far="0"]')!;
    slide.querySelector('.view')!.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
    slide.querySelector<HTMLElement>('.view')!.focus({ preventScroll: true });
  }

  /** Puts the middle picture of every tab back on what is chosen. */
  private settle(): void {
    for (const tab of Object.keys(REELS) as Reel[]) this.at[tab] = REELS[tab].findIndex((item) => item.id === this.choice[tab]);
    this.placeSlides();
    this.applyTheme();
  }

  private placeSlides(): void {
    if (this.tab === 'upgrades') return;
    const at = this.at[this.tab];
    for (const slide of this.reel.querySelectorAll<HTMLElement>('.slide')) {
      const off = Number(slide.dataset.i) - at;
      slide.style.setProperty('--off', String(off));
      slide.dataset.far = String(Math.min(3, Math.abs(off)));
      slide.querySelector<HTMLElement>('.view')!.tabIndex = Math.abs(off) < 2 ? 0 : -1;
    }
    this.root.querySelector<HTMLButtonElement>('.back-step')!.disabled = at === 0;
    this.root.querySelector<HTMLButtonElement>('.next-step')!.disabled = at === REELS[this.tab].length - 1;
    this.showDeals();
  }

  /** Under each picture: chosen, or its price. */
  private showDeals(): void {
    if (this.tab === 'upgrades') return;
    const { tab } = this;
    for (const slide of this.reel.querySelectorAll<HTMLElement>('.slide')) {
      const item = REELS[tab][Number(slide.dataset.i)];
      const mine = this.owned.has(item);
      const middle = slide.dataset.far === '0';
      const short = item.price - (this.player?.coins ?? 0);
      slide.toggleAttribute('data-locked', !mine);
      const deal = mine
        ? this.choice[tab] === item.id ? `<span class="picked">${icon('M4 12l6 6L20 6', 22)}</span>` : ''
        : middle && short <= 0 ? `<button type="button" class="get">Buy ${item.price} ${coin()}</button>`
          : middle ? `<span class="cost">${item.price} ${coin()}</span><small>${short} more to go</small>`
            : `<span class="cost">${item.price} ${coin()}</span>`;
      const html = (mine ? '' : `<i class="lock">${lockPic()}</i>`) + deal;
      const place = slide.querySelector<HTMLElement>('.deal')!;
      // Rebuilt only on a change, so a button is never swapped out under a finger.
      const key = `${mine}${middle}${short}${this.choice[tab] === item.id}`;
      if (place.dataset.key === key) continue;
      place.dataset.key = key;
      place.innerHTML = html;
    }
  }

  private markSide(): void {
    for (const button of this.settings.querySelectorAll<HTMLElement>('[data-side]')) {
      button.setAttribute('aria-pressed', String(button.dataset.side === this.choice.side));
    }
  }

  private applyTheme(): void {
    const ball = ballById(this.choice.ball);
    // A locked stage can still be looked at.
    const place = PLACES[this.at.place];
    const html = document.documentElement;
    html.dataset.place = place.id;
    html.style.setProperty('--ball', ball.main);
    html.style.setProperty('--ball-light', ball.light);
    html.style.setProperty('--ball-dark', ball.dark);
    html.style.setProperty('--ball-ink', ball.ink);
    html.style.setProperty('--ground', place.ground);
    html.style.setProperty('--edge', place.edge);
    this.backdrop.setPlace(place);
    sound.setPlace(place.id);
    for (const image of this.reel.querySelectorAll<HTMLImageElement>('.behind')) image.src = place.art;
    // Each button shows what is chosen now.
    const art: Record<Tab, string> = {
      mode: modeById(this.choice.mode).pic,
      place: `<img src="${placeById(this.choice.place).art}" alt="">`,
      ball: `<span class="ball" data-ball="${ball.id}"></span>`,
      power: powerPic[this.choice.power](),
      upgrades: upgradePic.bounce(),
    };
    const key = `${this.choice.mode} ${this.choice.place} ${ball.id} ${this.choice.power}`;
    const tabs = this.root.querySelector<HTMLElement>('.tabs')!;
    if (tabs.dataset.key === key) return;
    tabs.dataset.key = key;
    for (const button of tabs.querySelectorAll<HTMLElement>('[data-tab]')) button.querySelector('.tab-art')!.innerHTML = art[button.dataset.tab as Tab];
    this.paintBalls(tabs);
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
