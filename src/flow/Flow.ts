import './flow.css';
import type * as Phaser from 'phaser';
import { levelId, LEVELS, PER_STAGE } from '../levels';
import { arcDistance } from '../card/card';
import { openCard } from '../card/showCard';
import type { GameChoice, Menu } from '../menu/Menu';
import { starsHtml } from '../menu/StoryMap';
import type { RunExtras, SceneSetup } from '../scenes/PlayScene';
import type { Leaderboard, Score } from '../sim/leaderboard';
import { PRO, type Ghost, type Ghosts } from '../sim/ghosts';
import { COIN_VALUE, JUMP_COST, type LevelRun } from '../sim/levelRun';
import { Player } from '../sim/player';
import type { Wallets } from '../sim/wallets';
import type { Progress } from '../sim/progress';
import { ballKnowledge, knowledgeText, timingSummary, type Timing } from '../sim/timing';
import { NO_UPGRADES } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { starPic } from '../theme/pictures';
import { placeById, PLACES, type PlaceId } from '../theme/places';
import type { OnlineScores, Saved } from '../online/OnlineScores';
import { boardsHtml, localLists } from './boards';
import type { NameDialog } from './NameDialog';
import { PartyFlow } from './PartyFlow';

/** After this long with nobody touching the game, it gets ready for the next player and plays itself. */
const IDLE_MS = 45_000;

const DEMO_PAUSE_MS = 1500;
const DEMO_BALLS = ['red', 'gold', 'magma', 'planet', 'disco', 'basket', 'marble'] as const;

function ordinal(n: number): string {
  const teen = n % 100 > 10 && n % 100 < 14;
  return n + ((!teen && ['', 'st', 'nd', 'rd'][n % 10]) || 'th');
}

function onlineText(answer: Saved, name: string): string {
  if (typeof answer === 'number') return `Your best run is <b>${ordinal(answer)}</b> online.`;
  if (answer === 'taken') return `Online, ${name} is someone else. Change your name on the start page.`;
  return answer === 'offline' ? 'No internet, so it goes online later.' : 'It could not be saved online.';
}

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
  private playing = '';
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
    private readonly online: OnlineScores, private readonly who: NameDialog, private readonly wallets: Wallets,
  ) {
    menu.setPlayer(this.player);
    this.party = new PartyFlow(game, { 
      name: () => who.name,
      save: (place, level, { score, jumps, seconds }) => this.saveRoomScore(place, level, { name: who.name, score, jumps, seconds }),
      onLevel: () => menu.hide(), onLeave: () => this.toMenu(),
    });
    game.events.on('level-done', (run: LevelRun, timings: Timing[], extras: RunExtras) => (this.demo === null ? this.levelDone(run, timings, extras) : this.nextDemo()));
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

  /** This player is here now, with the coins, upgrades, balls and stages kept under their name. */
  playAs(name: string): void {
    if (name === this.playing) return;
    this.playing = name;
    this.player = name ? this.wallets.open(name) : new Player();
    this.menu.newPlayer(name, this.player);
  }

  /** The number of the chosen level on the boards. */
  private get id(): number {
    return levelId(this.choice.place, this.choice.level);
  }

  start(choice: GameChoice): void {
    this.choice = choice;
    this.demo = null;
    this.closePanel();
    (document.activeElement as HTMLElement | null)?.blur();
    const level = choice.tutorial ? null : LEVELS[choice.place][choice.level];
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
      ghost: level && this.ghosts.best(this.id, choice.difficulty),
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
    // After the game played itself, the next player starts at the title.
    if (!this.who.name) this.who.open();
  }

  private checkIdle(): void {
    if (this.party.active || this.levelOn || this.demo !== null || document.hidden || performance.now() - this.lastTouch < IDLE_MS) return;
    this.playAs('');
    this.who.forget();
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
      level: LEVELS[place][n % PER_STAGE],
      number: (n % PER_STAGE) + 1,
      upgrades: NO_UPGRADES,
      owed: 0,
      power: 'powerball',
      ghost: null,
      side: 'left',
      demo: true,
    };
    this.game.scene.start('play', setup);
  }

  private levelDone(run: LevelRun, timings: Timing[], { combo, arc }: RunExtras): void {
    const { player, choice, board, ghosts, id } = this;
    this.levelOn = false;
    this.lastTouch = performance.now();
    const won = run.status === 'won';
    const { coins } = run;
    const { jumps } = run.world;
    const spent = player.owed;
    const points = player.finishLevel({ won, coins, jumps });
    if (won) this.progress.win(id, choice.difficulty);

    board.reload();
    const score: Score = { name: this.who.name, score: points, jumps, seconds: run.level.seconds - run.secondsLeft };
    const rank = won ? board.rank(id, choice.difficulty, score) : null;
    const rival = ghosts.best(id, choice.difficulty);
    const newBest = won && ghosts.offer(id, choice.difficulty, { ...score, track: run.track });
    const knowledge = ballKnowledge(timings);
    const knowledgeLine = knowledge === null ? '' : `<p class="timing">${knowledgeText(knowledge)}</p>`;
    const timing = timingSummary(timings) + (combo.best > 1 ? `. Best combo: ${combo.best}` : '');
    const timingLine = timing && `<p class="timing">${timing}</p>`;
    const hasNext = choice.level + 1 < PER_STAGE && this.progress.isOpen(id + 1);
    const minus = (n: number) => (n ? `-${n}` : '0');
    const panel = this.openPanel(won ? `
      <h2>${starPic()}${newBest ? `You beat ${rivalName(rival)}` : `Level ${choice.level + 1} complete`}</h2>
      ${starsHtml(this.progress.stars(id))}
      <p>${raceText(points, rival, newBest)}</p>
      <dl>
        <div><dt>Coins ${coins}</dt><dd>${coins * COIN_VALUE}</dd></div>
        <div><dt>Jumps ${jumps}</dt><dd>${minus(jumps * JUMP_COST)}</dd></div>
        ${spent ? `<div><dt>Upgrades you bought</dt><dd>-${spent * COIN_VALUE}</dd></div>` : ''}
        <div class="total"><dt>Score</dt><dd>${points}</dd></div>
      </dl>
      ${knowledgeLine}
      ${timingLine}
      ${rank ? `<p class="places">You are <b>${ordinal(rank)}</b> on this device. <span aria-live="polite">Checking your place online.</span></p>` : ''}
      ${this.actions(hasNext, true)}
      <div class="rank"></div>` : `
      <h2>Time is up</h2>
      <p>You did not reach the star, so the coins from this level are lost.</p>
      ${knowledgeLine}
      ${timingLine}
      ${this.actions(false)}`);

    panel.querySelector('[data-do=map]')!.addEventListener('click', () => this.toMenu(true));
    panel.querySelector('[data-do=card]')?.addEventListener('click', () => openCard({
      name: score.name, ball: choice.ball, place: choice.place, level: choice.level, difficulty: choice.difficulty, score: points, coins, jumps,
      seconds: score.seconds, perfect: combo.perfect, combo: combo.best, race: 0, distance: arcDistance(arc), arc, knowledge,
    }));
    panel.querySelector('[data-do=again]')!.addEventListener('click', () => this.start(choice));
    panel.querySelector('[data-do=next]')?.addEventListener('click', () => this.start({ ...choice, level: choice.level + 1 }));
    if (won && points > 0) void this.saveScore(panel, score);
  }

  private actions(next: boolean, card = false): string {
    return `<div class="panel-actions">
      <button type="button" class="quiet" data-do="map">Map</button>
      ${card ? '<button type="button" class="quiet" data-do="card">Player card</button>' : ''}
      <button type="button" class="${next ? 'quiet' : 'go'}" data-do="again">Play again</button>
      ${next ? '<button type="button" class="go" data-do="next">Next level</button>' : ''}
    </div>`;
  }

  /** On this device first, so the score is safe without internet. Then online. */
  private async saveScore(panel: HTMLElement, score: Score): Promise<void> {
    const { board, choice: { difficulty }, id: level } = this;
    board.add(level, difficulty, score);
    const show = (lists: ReturnType<typeof localLists>) => {
      const mine = lists[difficulty].find((s) => (['name', 'score', 'jumps'] as const).every((k) => s[k] === score[k]) && Math.abs(s.seconds - score.seconds) < 0.01);
      panel.querySelector('.rank')!.innerHTML = boardsHtml(lists, difficulty, mine);
    };
    show(localLists(board, level));
    const answer = await this.online.save(level, difficulty, score);
    const line = panel.querySelector('.places span');
    if (line) line.innerHTML = onlineText(answer, score.name);
    const lists = typeof answer === 'number' && await this.online.top(level);
    if (lists) show(lists);
  }

  /** Rooms show the whole path, so their scores go on the Easy boards. */
  private async saveRoomScore(place: PlaceId, number: number, score: Score): Promise<string> {
    const { board } = this;
    const level = levelId(place, number);
    board.reload();
    const rank = board.rank(level, 'easy', score);
    board.add(level, 'easy', score);
    const online = onlineText(await this.online.save(level, 'easy', score), score.name);
    return `${placeById(place).name}, level ${number + 1}, Easy: ${rank ? `you are <b>${ordinal(rank)}</b> on this device. ` : ''}${online}`;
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
    document.querySelector('.card-dialog')?.remove();
    this.panel?.remove();
    this.panel = null;
  }
}
