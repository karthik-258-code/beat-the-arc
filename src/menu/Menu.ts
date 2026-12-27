import '@fontsource/titan-one/400.css';
import '@fontsource/baloo-2/600.css';
import './menu.css';
import type { Difficulty } from '../sim/preview';
import { ballById, BALLS, type BallId } from '../theme/balls';
import { drawBall } from '../theme/drawBall';
import { placeById, PLACES, type PlaceId } from '../theme/places';
import { Backdrop } from './Backdrop';

export type GameChoice = { ball: BallId; place: PlaceId; difficulty: Difficulty; tutorial: boolean };
type Tab = 'ball' | 'place' | 'upgrades';

const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'ball', name: 'Ball', icon: icon('<circle cx="12" cy="12" r="9"/><path d="M4 8c5 3 11 3 16 0M4 16c5-3 11-3 16 0"/>') },
  { id: 'place', name: 'Place', icon: icon('<path d="M2 20 9 7l5 8 3-5 5 10z"/>') },
  { id: 'upgrades', name: 'Upgrades', icon: icon('<path d="M12 20V5M5 12l7-7 7 7"/>') },
];

const UPGRADES = [
  { name: 'Power', effect: 'Jump farther', icon: icon('<path d="M13 2 5 14h6l-1 8 9-13h-6z"/>') },
  { name: 'Weight', effect: 'Smash buildings', icon: icon('<path d="M6 9h12l3 12H3zM9 9a3 3 0 1 1 6 0"/>') },
  { name: 'Bounce', effect: 'Rebound higher', icon: icon('<path d="M3 5l5 14 4-10 3 10 3-7 3 7"/>') },
  { name: 'Grip', effect: 'Hold steep slopes', icon: icon('<path d="M3 20 21 8M8 11a4 4 0 1 1 6-4"/>') },
];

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
  private choice: GameChoice = { ball: 'red', place: 'grass', difficulty: 'easy', tutorial: false };

  constructor(private readonly onPlay: (choice: GameChoice) => void) {
    this.root.className = 'menu';
    this.root.innerHTML = `
      <canvas class="menu-scene" aria-hidden="true"></canvas>
      <div class="menu-top">
        <span class="coins"><i aria-hidden="true"></i><span><b>0</b><span class="sr"> coins</span></span></span>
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
            <button type="button" class="level" aria-pressed="true"><b>1</b></button>
            ${[2, 3].map((n) => `<button type="button" class="level" disabled aria-label="Level ${n}, locked"><b>${n}</b><span>Locked</span></button>`).join('')}
          </div>
          <fieldset>
            <legend>Aim help</legend>
            ${PATH_HELP.map((d) => `<label><input type="radio" name="difficulty" value="${d.id}" ${d.id === 'easy' ? 'checked' : ''}><span><b>${d.name}</b>${d.note}</span></label>`).join('')}
          </fieldset>
          <div class="level-actions">
            <button type="submit" class="back" value="back">Back</button>
            <button type="submit" class="play" value="play" autofocus>Play level 1</button>
          </div>
        </form>
      </dialog>`;
    document.body.append(this.root);

    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    this.shelf = find('.shelf');
    this.panel = find('.panel');
    this.dialog = find('.levels');
    this.backdrop = new Backdrop(find('.menu-scene') as unknown as HTMLCanvasElement, placeById('grass'), ballById('red'));

    find('.start').addEventListener('click', () => this.chooseLevel());
    find('.tutorial-button').addEventListener('click', () => this.play(true));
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
      const card = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-pick]');
      if (!card) return;
      if (this.tab === 'ball') this.choice.ball = card.dataset.pick as BallId;
      else this.choice.place = card.dataset.pick as PlaceId;
      this.applyTheme();
    });

    const resized = new ResizeObserver(() => this.layout());
    resized.observe(this.root);
    resized.observe(this.shelf);
    this.openTab('ball');
    this.applyTheme();
    this.show();
  }

  show(): void {
    this.root.hidden = false;
    this.layout();
    this.backdrop.start();
  }

  hide(): void {
    this.root.hidden = true;
    this.backdrop.stop();
  }

  setCoins(coins: number): void {
    this.root.querySelector('.coins b')!.textContent = String(coins);
  }

  chooseLevel(): void {
    this.dialog.returnValue = '';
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

  private openTab(tab: Tab): void {
    this.tab = tab;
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
          ? PLACES.map((p) => `<button type="button" class="card place" data-pick="${p.id}" style="--sky:${p.skyTop};--low:${p.skyLow};--hill:${p.hills[1]};--ground:${p.ground};--edge:${p.edge}"><i class="view ${p.id}" aria-hidden="true"></i><span>${p.name}</span></button>`).join('')
          : UPGRADES.map((u) => `<div class="card upgrade">${u.icon}<b>${u.name}</b><span>${u.effect}</span><span class="pips" role="img" aria-label="Level 0 of 3"><i></i><i></i><i></i></span></div>`).join('') +
            '<p class="empty">Collect coins in a level to buy upgrades.</p>';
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
      const picked = card.dataset.pick === (this.tab === 'ball' ? this.choice.ball : this.choice.place);
      card.setAttribute('aria-pressed', String(picked));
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
    this.markPicked();
  }
}
