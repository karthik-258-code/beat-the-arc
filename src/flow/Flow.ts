import './flow.css';
import type * as Phaser from 'phaser';
import { LEVELS } from '../levels';
import type { GameChoice, Menu } from '../menu/Menu';
import { starsHtml } from '../menu/StoryMap';
import type { SceneSetup } from '../scenes/PlayScene';
import { cleanInitials, type Leaderboard, type Score } from '../sim/leaderboard';
import { PRO, type Ghost, type Ghosts } from '../sim/ghosts';
import { COIN_VALUE, JUMP_COST, type LevelRun } from '../sim/levelRun';
import { Player } from '../sim/player';
import type { Progress } from '../sim/progress';
import { timingSummary, type Timing } from '../sim/timing';
import { NO_UPGRADES } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { starPic } from '../theme/pictures';
import { PLACES } from '../theme/places';
import { boardsHtml } from './boards';
import { PartyFlow } from './PartyFlow';

/** After this long with nobody touching the game, it gets ready for the next player and plays itself. */
const IDLE_MS = 45_000;

const DEMO_PAUSE_MS = 1500;
const DEMO_BALLS = ['red', 'gold', 'magma', 'planet', 'disco', 'basket', 'marble'] as const;

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

const rivalName = ({ name }: Ghost) => (name === PRO ? 'the pro' : name || 'the best run');

function raceText(points: number, rival: Ghost, newBest: boolean): string {
  const gap = Math.abs(points - rival.score);
  const who = rivalName(rival);
  if (newBest) return gap ? `${gap} points ahead. The next player races you.` : 'Same score, but a tidier run. The next player races you.';
  return gap ? `${gap} points behind ${who}.` : `Same score as ${who}, who used fewer jumps or less time.`;
}

/** Leads a player from the start page into one level, to its result, and back. */
export class Flow {
  readonly party: PartyFlow;
  private player = new Player();
  private choice!: GameChoice;
  private panel: HTMLElement | null = null;
  private lastTouch = performance.now();
  /** A level with a clock is on, which ends by itself. */
  private levelOn = false;
  /** The game is playing itself. Counts the levels shown. */
  private demo: number | null = null;

  constructor(
    private readonly game: Phaser.Game, private readonly menu: Menu,
    private readonly board: Leaderboard, private readonly ghosts: Ghosts, private readonly progress: Progress,
  ) {
    menu.setPlayer(this.player);
    this.party = new PartyFlow(game, { onLevel: () => menu.hide(), onLeave: () => this.toMenu() });
    game.events.on('level-done', (run: LevelRun, timings: Timing[]) => (this.demo === null ? this.levelDone(run, timings) : this.nextDemo()));
    game.events.on('menu', (open?: string) => (this.party.active ? this.party.leave() : this.toMenu(open === 'levels')));
    for (const type of ['pointerdown', 'pointermove', 'keydown']) {
      addEventListener(type, () => (this.lastTouch = performance.now()), true);
    }
    for (const type of ['pointerdown', 'keydown']) {
      addEventListener(type, () => {
        if (this.demo !== null) this.toMenu();
      }, true);
    }
    setInterval(() => this.checkIdle(), 1000);
  }

  start(choice: GameChoice): void {
    this.choice = choice;
    this.demo = null;
    this.closePanel();
    (document.activeElement as HTMLElement | null)?.blur();
    const level = choice.tutorial ? null : LEVELS[choice.level];
    this.levelOn = level !== null;
    sound.setPlace(choice.place);
    const setup: SceneSetup = {
      ball: choice.ball,
      place: choice.place,
      difficulty: choice.difficulty,
      level,
      number: choice.level + 1,
      upgrades: choice.tutorial ? NO_UPGRADES : { ...this.player.upgrades },
      owed: this.player.owed,
      power: choice.power,
      ghost: level && this.ghosts.best(choice.level, choice.difficulty),
      side: choice.side,
      demo: false,
    };
    this.game.scene.start('play', setup);
  }

  private toMenu(map = false): void {
    this.closePanel();
    this.levelOn = false;
    this.demo = null;
    this.game.scene.stop('play');
    this.menu.show();
    if (map) this.menu.showMap();
  }

  private checkIdle(): void {
    if (this.party.active || this.levelOn || this.demo !== null || document.hidden || performance.now() - this.lastTouch < IDLE_MS) return;
    this.player = new Player();
    this.menu.newPlayer(this.player);
    this.closePanel();
    this.menu.hide();
    this.demo = 0;
    this.showDemo();
  }

  private nextDemo(): void {
    setTimeout(() => {
      if (this.demo === null) return;
      this.demo++;
      this.showDemo();
    }, DEMO_PAUSE_MS);
  }

  /** Plays the levels in turn, each on another stage with another ball. */
  private showDemo(): void {
    const n = this.demo!;
    const place = PLACES[n % PLACES.length].id;
    sound.setPlace(place);
    const setup: SceneSetup = {
      ball: DEMO_BALLS[n % DEMO_BALLS.length],
      place,
      difficulty: 'easy',
      level: LEVELS[n % LEVELS.length],
      number: (n % LEVELS.length) + 1,
      upgrades: NO_UPGRADES,
      owed: 0,
      power: 'powerball',
      ghost: null,
      side: 'left',
      demo: true,
    };
    this.game.scene.start('play', setup);
  }

  private levelDone(run: LevelRun, timings: Timing[]): void {
    const { player, choice, board, ghosts } = this;
    this.levelOn = false;
    this.lastTouch = performance.now();
    const won = run.status === 'won';
    const { coins } = run;
    const { jumps } = run.world;
    const spent = player.owed;
    const points = player.finishLevel({ won, coins, jumps });
    if (won) this.progress.win(choice.level, choice.difficulty);

    board.reload();
    const score: Score = { initials: '', score: points, jumps, seconds: run.level.seconds - run.secondsLeft };
    const rank = won ? board.rank(choice.level, choice.difficulty, score) : null;
    const rival = ghosts.best(choice.level, choice.difficulty);
    const newBest = won && ghosts.offer(choice.level, choice.difficulty, { ...score, track: run.track });
    const timing = timingSummary(timings);
    const timingLine = timing && `<p class="timing">${timing}</p>`;
    const hasNext = this.progress.isOpen(choice.level + 1);
    const minus = (n: number) => (n ? `-${n}` : '0');
    const panel = this.openPanel(won ? `
      <h2>${starPic()}${newBest ? `You beat ${rivalName(rival)}` : `Level ${choice.level + 1} complete`}</h2>
      ${starsHtml(this.progress.stars(choice.level))}
      <p>${raceText(points, rival, newBest)}</p>
      <dl>
        <div><dt>Coins ${coins}</dt><dd>${coins * COIN_VALUE}</dd></div>
        <div><dt>Jumps ${jumps}</dt><dd>${minus(jumps * JUMP_COST)}</dd></div>
        ${spent ? `<div><dt>Upgrades you bought</dt><dd>-${spent * COIN_VALUE}</dd></div>` : ''}
        <div class="total"><dt>Score</dt><dd>${points}</dd></div>
      </dl>
      ${timingLine}
      <div class="rank">${rank ? this.initialsForm(rank) : ''}</div>
      ${this.actions(hasNext)}` : `
      <h2>Time is up</h2>
      <p>You did not reach the star, so the coins from this level are lost.</p>
      ${timingLine}
      ${this.actions(false)}`);

    panel.querySelector('[data-do=map]')!.addEventListener('click', () => this.toMenu(true));
    panel.querySelector('[data-do=again]')!.addEventListener('click', () => this.start(choice));
    panel.querySelector('[data-do=next]')?.addEventListener('click', () => this.start({ ...choice, level: choice.level + 1 }));
    if (rank) this.takeInitials(panel, score, newBest);
  }

  private actions(next: boolean): string {
    return `<div class="panel-actions">
      <button type="button" class="quiet" data-do="map">Map</button>
      <button type="button" class="${next ? 'quiet' : 'go'}" data-do="again">Play again</button>
      ${next ? '<button type="button" class="go" data-do="next">Next level</button>' : ''}
    </div>`;
  }

  private initialsForm(rank: number): string {
    return `<form><label for="initials">You are ${ordinal(rank)} on this board. Enter three initials.</label>
      <div><input id="initials" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <button type="submit" class="go" disabled>Save score</button></div></form>`;
  }

  private takeInitials(panel: HTMLElement, score: Score, newBest: boolean): void {
    const { board, choice } = this;
    const form = panel.querySelector('form')!;
    const input = form.querySelector('input')!;
    const save = form.querySelector('button')!;
    input.addEventListener('input', () => {
      input.value = cleanInitials(input.value);
      save.disabled = input.value.length !== 3;
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (input.value.length !== 3) return;
      const saved = { ...score, initials: input.value };
      board.add(choice.level, choice.difficulty, saved);
      if (newBest) this.ghosts.sign(choice.level, choice.difficulty, saved.initials);
      const mine = board.top(choice.level, choice.difficulty)
        .find((s) => (Object.keys(saved) as (keyof Score)[]).every((k) => s[k] === saved[k]));
      panel.querySelector('.rank')!.innerHTML = boardsHtml(board, choice.level, choice.difficulty, mine);
    });
    input.focus();
  }

  private openPanel(html: string): HTMLElement {
    this.closePanel();
    const panel = document.createElement('section');
    panel.className = 'flow-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Result');
    panel.tabIndex = -1;
    panel.innerHTML = html;
    document.body.append(panel);
    // Focus the panel, not a button: the player may still be pressing a key.
    panel.focus();
    this.panel = panel;
    return panel;
  }

  private closePanel(): void {
    this.panel?.remove();
    this.panel = null;
  }
}
