import './flow.css';
import type * as Phaser from 'phaser';
import { LEVELS } from '../levels';
import type { GameChoice, Menu } from '../menu/Menu';
import type { SceneSetup } from '../scenes/PlayScene';
import { cleanInitials, type Leaderboard, type Score } from '../sim/leaderboard';
import { COIN_VALUE, JUMP_COST, type LevelRun } from '../sim/levelRun';
import { Session } from '../sim/session';
import { NO_UPGRADES } from '../sim/upgrades';
import { icon, UPGRADES } from '../theme/icons';
import { boardsHtml } from './boards';

const SHOP_SECONDS = 10;
/** The last screen goes back to the start page after this long with nobody touching it. */
const IDLE_SECONDS = 30;

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** Leads one player from the start page through the levels and shops to the leaderboard. */
export class Flow {
  private session = new Session(0);
  private choice!: GameChoice;
  private panel: HTMLElement | null = null;
  /** Undoes the timers and listeners of the panel on screen. */
  private cleanup: () => void = () => {};

  constructor(private readonly game: Phaser.Game, private readonly menu: Menu, private readonly board: Leaderboard) {
    game.events.on('level-done', (run: LevelRun) => this.levelDone(run));
    game.events.on('menu', (open?: string) => this.toMenu(open === 'levels'));
  }

  start(choice: GameChoice): void {
    this.choice = choice;
    this.session = new Session(choice.level);
    this.playLevel();
  }

  private playLevel(): void {
    this.closePanel();
    (document.activeElement as HTMLElement | null)?.blur();
    const { session, choice } = this;
    const setup: SceneSetup = {
      ball: choice.ball,
      place: choice.place,
      difficulty: choice.difficulty,
      level: choice.tutorial ? null : LEVELS[session.levelIndex],
      number: session.levelIndex + 1,
      upgrades: choice.tutorial ? NO_UPGRADES : { ...session.upgrades },
      coins: session.coins,
      jumps: session.jumps,
    };
    this.game.scene.start('play', setup);
  }

  private toMenu(levels = false): void {
    this.closePanel();
    this.game.scene.stop('play');
    this.menu.show();
    if (levels) this.menu.chooseLevel();
  }

  private levelDone(run: LevelRun): void {
    this.session.finishLevel({
      coins: run.coins, jumps: run.world.jumps, seconds: run.level.seconds - run.secondsLeft,
    });
    const title = run.status === 'won' ? `Level ${this.session.levelIndex + 1} complete` : 'Time is up';
    const lost = run.status === 'won' ? '' : '<p>You did not reach the star, so the coins from this level are lost.</p>';
    if (this.session.isLast) this.showFinal(title, lost);
    else this.showShop(title, lost);
  }

  private showShop(title: string, note: string): void {
    const { session } = this;
    this.menu.unlock(session.levelIndex + 2);
    const panel = this.openPanel(`
      <h2>${title}</h2>${note}
      <p class="wallet"><span>Coins <b data-coins></b></span><span>Score <b data-score></b></span></p>
      <p>Coins you keep are worth ${COIN_VALUE} points each. Upgrades last until your run ends.</p>
      <div class="shop">${UPGRADES.map((u) => `
        <button type="button" data-buy="${u.id}">${icon(u.path)}<b>${u.name}</b><span>${u.effect}</span>
          <span class="pips" role="img"><i></i><i></i><i></i></span><span class="price"></span></button>`).join('')}
      </div>
      <button type="button" class="go">Level ${session.levelIndex + 2} <span data-left></span></button>`);

    const update = () => {
      panel.querySelector('[data-coins]')!.textContent = String(session.coins);
      panel.querySelector('[data-score]')!.textContent = String(session.score);
      for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-buy]')) {
        const id = button.dataset.buy as (typeof UPGRADES)[number]['id'];
        const price = session.price(id);
        const owned = session.upgrades[id];
        // Kept focusable, so the keyboard does not lose its place after buying.
        button.setAttribute('aria-disabled', String(price === null || price > session.coins));
        button.querySelector('.price')!.textContent = price === null ? 'Full' : `${price} coins`;
        button.querySelector('.pips')!.setAttribute('aria-label', `Step ${owned} of 3`);
        button.querySelectorAll('.pips i').forEach((pip, i) => pip.toggleAttribute('data-on', i < owned));
      }
    };
    update();
    panel.querySelector('.shop')!.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-buy]');
      if (button && session.buy(button.dataset.buy as (typeof UPGRADES)[number]['id'])) update();
    });

    const next = () => {
      session.next();
      this.playLevel();
    };
    panel.querySelector('.go')!.addEventListener('click', next);
    const left = panel.querySelector('[data-left]')!;
    this.countDown(SHOP_SECONDS, (seconds) => (left.textContent = `in ${seconds}`), next);
  }

  private showFinal(title: string, note: string): void {
    const { session, board, choice } = this;
    board.reload();
    const score: Score = { initials: '', score: session.score, jumps: session.jumps, seconds: session.seconds };
    const rank = session.ranked ? board.rank(choice.difficulty, score) : null;
    const panel = this.openPanel(`
      <h2>${title}</h2>${note}
      <dl>
        <div><dt>Coins left ${session.coins}</dt><dd>${session.coins * COIN_VALUE}</dd></div>
        <div><dt>Jumps ${session.jumps}</dt><dd>${session.jumps ? `-${session.jumps * JUMP_COST}` : 0}</dd></div>
        <div class="total"><dt>Final score</dt><dd>${session.score}</dd></div>
      </dl>
      <div class="rank">${this.rankHtml(rank)}</div>
      <div class="panel-actions">
        <button type="button" class="quiet" data-do="menu">Menu</button>
        <button type="button" class="go" data-do="again">Play again</button>
      </div>`);

    panel.querySelector('[data-do=menu]')!.addEventListener('click', () => this.toMenu());
    panel.querySelector('[data-do=again]')!.addEventListener('click', () => this.start({ ...choice, level: 0 }));
    const form = panel.querySelector('form');
    if (form) {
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
        board.add(choice.difficulty, saved);
        const mine = board.top(choice.difficulty).find((s) => (Object.keys(saved) as (keyof Score)[]).every((k) => s[k] === saved[k]));
        panel.querySelector('.rank')!.innerHTML = boardsHtml(board, choice.difficulty, mine);
      });
      input.focus();
    }

    const restart = () => this.countDown(IDLE_SECONDS, () => {}, () => this.toMenu());
    restart();
    panel.addEventListener('pointerdown', restart);
    panel.addEventListener('keydown', restart);
  }

  private rankHtml(rank: number | null): string {
    if (rank === null) {
      return this.session.ranked ? '' : '<p>Practice run. Start from level 1 to get on the leaderboard.</p>';
    }
    return `<form><label for="initials">You are ${ordinal(rank)} on this board. Enter three initials.</label>
      <div><input id="initials" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <button type="submit" class="go" disabled>Save score</button></div></form>`;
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
    // Focus the panel, not a button: the player may still be pressing the space bar.
    panel.focus();
    this.panel = panel;
    return panel;
  }

  private closePanel(): void {
    this.cleanup();
    this.cleanup = () => {};
    this.panel?.remove();
    this.panel = null;
  }

  private countDown(seconds: number, show: (left: number) => void, done: () => void): void {
    this.cleanup();
    const end = performance.now() + seconds * 1000;
    const tick = () => {
      const left = Math.ceil((end - performance.now()) / 1000);
      if (left > 0) return show(left);
      clearInterval(timer);
      done();
    };
    const timer = window.setInterval(tick, 200);
    this.cleanup = () => clearInterval(timer);
    tick();
  }
}
