import './flow.css';
import type * as Phaser from 'phaser';
import { LEVELS } from '../levels';
import type { GameChoice, Menu } from '../menu/Menu';
import type { SceneSetup } from '../scenes/PlayScene';
import { cleanInitials, type Leaderboard, type Score } from '../sim/leaderboard';
import { COIN_VALUE, JUMP_COST, type LevelRun } from '../sim/levelRun';
import { Player } from '../sim/player';
import { NO_UPGRADES } from '../sim/upgrades';
import { boardsHtml } from './boards';

/** After this long with nobody touching the game, it gets ready for the next player. */
const IDLE_MS = 45_000;

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** Leads a player from the start page into one level, to its result, and back. */
export class Flow {
  private player = new Player();
  private choice!: GameChoice;
  private panel: HTMLElement | null = null;
  private lastTouch = performance.now();
  /** A level with a clock is on, which ends by itself. */
  private levelOn = false;

  constructor(private readonly game: Phaser.Game, private readonly menu: Menu, private readonly board: Leaderboard) {
    menu.setPlayer(this.player);
    game.events.on('level-done', (run: LevelRun) => this.levelDone(run));
    game.events.on('menu', (open?: string) => this.toMenu(open === 'levels'));
    for (const type of ['pointerdown', 'pointermove', 'keydown']) {
      addEventListener(type, () => (this.lastTouch = performance.now()), true);
    }
    setInterval(() => this.checkIdle(), 1000);
  }

  start(choice: GameChoice): void {
    this.choice = choice;
    this.closePanel();
    (document.activeElement as HTMLElement | null)?.blur();
    const level = choice.tutorial ? null : LEVELS[choice.level];
    this.levelOn = level !== null;
    const setup: SceneSetup = {
      ball: choice.ball,
      place: choice.place,
      difficulty: choice.difficulty,
      level,
      number: choice.level + 1,
      upgrades: choice.tutorial ? NO_UPGRADES : { ...this.player.upgrades },
      owed: this.player.owed,
      power: choice.power,
      side: choice.side,
    };
    this.game.scene.start('play', setup);
  }

  private toMenu(levels = false): void {
    this.closePanel();
    this.levelOn = false;
    this.game.scene.stop('play');
    this.menu.show();
    if (levels) this.menu.chooseLevel();
  }

  private checkIdle(): void {
    if (this.levelOn || performance.now() - this.lastTouch < IDLE_MS) return;
    if (!this.player.fresh) {
      this.player = new Player();
      this.menu.setPlayer(this.player);
    }
    if (!this.menu.shown) this.toMenu();
  }

  private levelDone(run: LevelRun): void {
    const { player, choice, board } = this;
    this.levelOn = false;
    this.lastTouch = performance.now();
    const won = run.status === 'won';
    const { coins } = run;
    const { jumps } = run.world;
    const spent = player.owed;
    const points = player.finishLevel({ won, coins, jumps });
    if (won) this.menu.unlock(choice.level + 2);

    board.reload();
    const score: Score = { initials: '', score: points, jumps, seconds: run.level.seconds - run.secondsLeft };
    const rank = won ? board.rank(choice.level, choice.difficulty, score) : null;
    const hasNext = choice.level + 1 < this.menu.openLevels;
    const minus = (n: number) => (n ? `-${n}` : '0');
    const panel = this.openPanel(won ? `
      <h2>Level ${choice.level + 1} complete</h2>
      <dl>
        <div><dt>Coins ${coins}</dt><dd>${coins * COIN_VALUE}</dd></div>
        <div><dt>Jumps ${jumps}</dt><dd>${minus(jumps * JUMP_COST)}</dd></div>
        ${spent ? `<div><dt>Upgrades you bought</dt><dd>-${spent * COIN_VALUE}</dd></div>` : ''}
        <div class="total"><dt>Score</dt><dd>${points}</dd></div>
      </dl>
      <div class="rank">${rank ? this.initialsForm(rank) : ''}</div>
      ${this.actions(hasNext)}` : `
      <h2>Time is up</h2>
      <p>You did not reach the star, so the coins from this level are lost.</p>
      ${this.actions(false)}`);

    panel.querySelector('[data-do=menu]')!.addEventListener('click', () => this.toMenu());
    panel.querySelector('[data-do=again]')!.addEventListener('click', () => this.start(choice));
    panel.querySelector('[data-do=next]')?.addEventListener('click', () => this.start({ ...choice, level: choice.level + 1 }));
    if (rank) this.takeInitials(panel, score);
  }

  private actions(next: boolean): string {
    return `<div class="panel-actions">
      <button type="button" class="quiet" data-do="menu">Menu</button>
      <button type="button" class="${next ? 'quiet' : 'go'}" data-do="again">Play again</button>
      ${next ? '<button type="button" class="go" data-do="next">Next level</button>' : ''}
    </div>`;
  }

  private initialsForm(rank: number): string {
    return `<form><label for="initials">You are ${ordinal(rank)} on this board. Enter three initials.</label>
      <div><input id="initials" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <button type="submit" class="go" disabled>Save score</button></div></form>`;
  }

  private takeInitials(panel: HTMLElement, score: Score): void {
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
