import * as Phaser from 'phaser';
import { BallView } from './BallView';
import { EmojiPicker } from './EmojiPicker';
import { KeyPicker } from './KeyPicker';
import { lessonHtml } from './lessons';
import { GhostView } from './GhostView';
import { LevelView, STAR_TAKE_SECONDS } from './LevelView';
import { PartyView } from './PartyView';
import { PlaceView } from './PlaceView';
import { PowerFx, reducedMotion } from './PowerFx';
import { Scenery } from './Scenery';
import type { RunLike, WorldLike } from './runLike';
import { controls, type Action } from '../controls/Controls';
import { practice } from '../levels/practice';
import type { Level } from '../levels/testHill';
import type { Member } from '../party/protocol';
import type { RemoteRun } from '../party/RemoteRun';
import { AutoPlayer, type Plan } from '../sim/autoPlayer';
import { AimInput, type AimSource } from '../sim/aimInput';
import { BestArc } from '../sim/bestArc';
import { Combo } from '../sim/combo';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Dir, type Vec } from '../sim/constants';
import type { Ghost } from '../sim/ghosts';
import { dashes, visiblePath, type Difficulty } from '../sim/preview';
import { frameRace } from '../sim/raceCamera';
import { COMBO_GOAL, Tutorial, type TutorialStep } from '../sim/tutorial';
import { LevelRun, levelScore, type GoalLevel } from '../sim/levelRun';
import { SURFACES, type Surface } from '../sim/surface';
import { rateRelease, timingText, type Timing } from '../sim/timing';
import { applyUpgrades, type UpgradeLevels } from '../sim/upgrades';
import { sound } from '../sound/Sound';
import { ballById, type BallId } from '../theme/balls';
import type { Side } from '../menu/Menu';
import type { PowerupId } from '../sim/powerups';
import { POWER_ORDER, POWERUPS } from '../theme/icons';
import { powerPic } from '../theme/pictures';
import { placeById, type PlaceId, type PlaceStyle } from '../theme/places';

/** At least this much of the world is shown each way, in meters. */
const VIEW_HEIGHT = 14;
const VIEW_WIDTH = 15;
/** How much of the earth past each end of the land can come into view, in meters. */
const PAST_END = 1.5;
/** Far more than any jump or fall, so the view is only held at the sides. */
const TALL = 400;
const STATS = [['level', 'Level'], ['coins', 'Coins'], ['jumps', 'Jumps'], ['time', 'Time'], ['score', 'Score']]
  .map(([id, name]) => `<span class="stat-${id}">${name} <b data-stat="${id}"></b></span>`).join('');
const color = (hex: string) => parseInt(hex.slice(1), 16);
/** A press shorter than this is a tap, which uses a held Double jump in the air. */
const TAP_MS = 250;
/** Lets the player see the star fly into the ball before the result covers it. */
const FINISH_PAUSE_MS = 1500;
const TIME_UP_PAUSE_MS = 700;
const TIMING_SHOWN_MS = 1600;
/** How long a finished lesson is praised before the next one. */
const PRAISE_MS = 1300;
/** In the tutorial, coins come back this long after the first one was taken. */
const REFILL_MS = 2500;
/** Time in each frame for working out how well a jump was timed. */
const RATING_BUDGET_MS = 4;

/** More about a finished run, for the player card. */
export type RunExtras = { combo: Combo; arc: Vec[] };

export type PartySetup = {
  run: RemoteRun;
  members: Member[];
  emoji: (n: number) => void;
  /** A big screen that shows everyone and has no ball of its own. */
  watch?: boolean;
};

export type SceneSetup = {
  ball: BallId;
  place: PlaceId;
  difficulty: Difficulty;
  /** Null for the tutorial, which has no goal or clock. */
  level: GoalLevel | null;
  number: number;
  upgrades: UpgradeLevels;
  /** Coins spent on upgrades that come off this level's score. */
  owed: number;
  /** The power this run starts with. */
  power: PowerupId;
  /** The run to beat, or null when there is no race. */
  ghost: Ghost | null;
  /** Screen edge for the power buttons. */
  side: Side;
  /** Set when the level runs on the server with other players. */
  party?: PartySetup;
  /** The game plays itself until someone touches it. */
  demo: boolean;
  /** Tells a new player how to jump, until they have. */
  teach?: boolean;
};

/** Solid balls add a hard knock when they land. */
const HARD_BALLS: BallId[] = ['marble', 'bowling', 'gold'];
const POWER_SOUNDS: Record<PowerupId, string> = {
  powerball: 'power', superBounce: 'power', superSpeed: 'speed', rewind: 'rewind', double: 'jump',
};

export class PlayScene extends Phaser.Scene {
  private run: RunLike | null = null;
  /** The run when it is on this device, which can be rated and saved. */
  private solo: LevelRun | null = null;
  private partyView: PartyView | null = null;
  private emojis: EmojiPicker | null = null;
  private level!: Level;
  private levelView: LevelView | null = null;
  private ghostView: GhostView | null = null;
  /** The last jump, while its timing is being worked out. */
  private rating: Generator<void, Timing | null> | null = null;
  private timings: Timing[] = [];
  private combo = new Combo();
  private bestArc = new BestArc();
  /** Something was hit in this frame. A quick bounce can fall between two frames, or two messages from the server. */
  private landed = false;
  private sim!: WorldLike;
  private aim!: AimInput;
  private difficulty: Difficulty = 'easy';
  private terrain!: Phaser.GameObjects.Graphics;
  private guide!: Phaser.GameObjects.Graphics;
  private ball!: BallView;
  private fx!: PowerFx;
  private cancelButtons: HTMLButtonElement[] = [];
  private hud!: HTMLDivElement;
  private hintShown = '';
  private info!: HTMLElement;
  private hint!: HTMLElement;
  private lesson!: HTMLElement;
  private powers!: HTMLElement;
  private players!: HTMLElement;
  private playersShown = '';
  /** What the power buttons show now, to rebuild them only on a change. */
  private powersShown = '';
  private finished = false;
  /** Where a big screen looks now. */
  private watched: { x: number; y: number; height: number } | null = null;
  private pressed: { at: number; dir: Dir; inAir: boolean } | null = null;
  /** News about a power, shown for a moment. */
  private notice: { text: string; until: number } | null = null;
  private setup!: SceneSetup;
  private place!: PlaceStyle;
  private surface!: Surface;
  private placeView!: PlaceView;
  private tutorial: Tutorial | null = null;
  private lessonStep: TutorialStep = 'hold';
  private praiseUntil = 0;
  private lessonShown = '';
  private keyPicker: KeyPicker | null = null;
  private refillAt = 0;
  private scenery!: Scenery;
  private robot: { player: AutoPlayer; thinking: Generator<void, Plan> | null; plan: Plan | null } | null = null;
  /** What was already heard, to notice what is new. */
  private heard = { coins: 0, powerups: 0, bounceArmed: false, coinAt: 0, coinRow: 0 };

  constructor() {
    super('play');
  }

  init(setup: SceneSetup): void {
    this.setup = setup;
    this.difficulty = setup.difficulty;
    this.place = placeById(setup.place);
    const { surface, ball } = applyUpgrades(setup.upgrades, SURFACES[setup.place]);
    this.surface = surface;
    this.tutorial = setup.level ? null : new Tutorial();
    this.solo = setup.party ? null : new LevelRun(setup.level ?? practice, surface, ball, setup.level ? setup.power : undefined);
    this.run = setup.party?.run ?? this.solo;
    this.level = this.run!.level;
    this.finished = false;
    this.watched = null;
    this.pressed = null;
    this.notice = null;
    this.rating = null;
    this.timings = [];
    this.combo = new Combo();
    this.bestArc = new BestArc();
    this.lessonStep = 'hold';
    this.lessonShown = '';
    this.praiseUntil = this.refillAt = 0;
    this.robot = setup.demo && this.solo ? { player: new AutoPlayer(this.solo, surface), thinking: null, plan: null } : null;
    this.heard = { coins: 0, powerups: 0, bounceArmed: false, coinAt: 0, coinRow: 0 };
  }

  create(): void {
    this.scenery = new Scenery(this.place);
    this.sim = this.run!.world;
    this.aim = new AimInput();
    this.terrain = this.add.graphics();
    this.drawTerrain();

    this.levelView = this.run && new LevelView(this, this.run);
    this.ghostView = this.setup.ghost && new GhostView(this, this.setup.ghost);
    this.partyView = this.setup.party ? new PartyView(this, this.setup.party.run, this.setup.party.members) : null;
    this.ball = new BallView(this, this.level.ground, ballById(this.setup.ball));
    this.fx = new PowerFx(this, this.ball.texture, (strength) => this.shake(strength));
    this.placeView = new PlaceView(this, this.level.ground, this.place, this.surface);
    this.guide = this.add.graphics();

    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);
    this.addHud();
    this.addInput();
    this.addCancelButtons();
    if (this.setup.party && !this.watching) {
      this.emojis = new EmojiPicker(this.setup.side === 'left' ? 'right' : 'left', this.setup.party.emoji);
      this.hud.append(this.emojis.root);
    }
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this);
      this.emojis?.remove();
      this.emojis = null;
      this.keyPicker = null;
      sound.setCombo(0);
      this.hud.remove();
      this.scenery.remove();
      sound.setRoll(0);
    });
  }

  update(_time: number, delta: number): void {
    (this.run ?? this.sim).advance(delta);
    if (this.run && this.run.status !== 'playing' && !this.finished) this.finish(this.run);
    const smashed = this.levelView?.update(delta) ?? 0;
    this.playSounds(smashed);
    this.aim.update(performance.now(), { settled: this.sim.settled, canJump: this.sim.canJump() });
    this.letRobotPlay();
    this.workOutTiming(RATING_BUDGET_MS);
    if (this.run && !this.finished) this.ghostView?.show(this.run.level.seconds - this.run.secondsLeft);

    const p = this.sim.drawPosition;
    if (!this.finished && !this.watching) this.bestArc.update(p, this.sim.jumps, this.sim.touching || this.landed);
    this.ball.show(p, this.sim.rotation);
    if (this.setup.party) {
      this.ball.setVisible(!this.watching && !this.setup.party.run.mine?.gone);
      for (const used of this.setup.party.run.takeUsed()) {
        if (used.ball === this.setup.party.run.me) this.showPower(used.id, used.at, used.from);
        else this.partyView!.power(used);
      }
      this.partyView!.update(delta);
      this.showPlayers(this.setup.party);
    }
    this.fx.update(delta, p, this.sim.velocity, this.sim.powerArmed, this.sim.bounceArmed, !this.watching && !this.setup.party?.run.mine?.gone);
    if (this.watching) this.watchRace(delta);
    this.placeView.update(delta, p, this.sim.velocity, this.sim.touching);
    this.moveScenery();
    this.drawGuide();
    const swinging = this.aim.current(performance.now()) !== null;
    const holding = swinging || this.aim.waiting;
    if (swinging) this.tutorial?.on('aim');
    const touch = this.hud.hasAttribute('data-touch');
    this.hud.toggleAttribute('data-holding', holding);
    const hint = this.setup.demo ? '' : this.hintText(holding, touch);
    // Compared as written: the browser may hand its own version back.
    if (hint !== this.hintShown) this.hint.innerHTML = this.hintShown = hint;
    this.showPowers();
    this.showStats();
    if (this.tutorial) this.teach(this.tutorial, touch);
    if (this.setup.teach) setText(this.lesson, touch && this.sim.jumps === 0 && !holding && !this.finished ? 'Hold the side you want to go to. Let go to jump.' : '');
    if (this.setup.demo) setText(this.lesson, touch ? 'Touch to play' : 'Press any key to play');
  }

  /** Shows the lesson, and hands out what it needs. */
  private teach(tutorial: Tutorial, touch: boolean): void {
    const now = performance.now();
    const solo = this.solo!;
    // A phone has no keys to choose.
    if (tutorial.step === 'keys' && touch) tutorial.on('keys');
    if (tutorial.step !== this.lessonStep) {
      const done = this.lessonStep;
      this.lessonStep = tutorial.step;
      if (done !== 'hold' && done !== 'keys' && tutorial.step !== 'hold') {
        this.praiseUntil = now + PRAISE_MS;
        sound.play('pickup', { gain: 0.35 });
      }
    }
    const praise = now < this.praiseUntil;
    const { power } = tutorial;
    const armed = (power === 'powerball' && this.sim.powerArmed) || (power === 'superBounce' && this.sim.bounceArmed);
    if (power && !praise && !armed && !solo.count(power)) solo.give(power);
    if (solo.taken.size && !this.refillAt) this.refillAt = now + REFILL_MS;
    if (this.refillAt && now > this.refillAt && !this.rating) {
      this.refillAt = 0;
      solo.refill();
      this.heard.coins = 0;
    }
    const html = lessonHtml(tutorial, touch, praise);
    if (html !== this.lessonShown) this.lesson.innerHTML = this.lessonShown = html;
    this.keyPicker!.show(tutorial.step === 'keys' && !praise);
  }

  private playSounds(smashed: number): void {
    const { run, heard } = this;
    const hit = this.sim.takeImpact();
    this.landed = hit > 0.5;
    if (heard.bounceArmed && !this.sim.bounceArmed) {
      sound.play('spring', { gain: 0.8 });
      this.tutorial?.on('superBounce');
    }
    heard.bounceArmed = this.sim.bounceArmed;
    if (hit > 1.2) {
      this.placeView.land(this.sim.drawPosition, hit);
      const force = Math.min(1, hit / 15);
      // A hard landing is louder and a little deeper.
      sound.play(`bounce-${this.place.id}`, { gain: 0.12 + force ** 1.4 * 0.75, rate: 1.12 - force * 0.18 });
      if (HARD_BALLS.includes(this.setup.ball)) {
        sound.play('knock', { gain: force * 0.6, rate: this.setup.ball === 'bowling' ? 0.72 : 1.15 });
      }
    }
    for (let i = 0; i < Math.min(3, smashed); i++) sound.play('smash', { gain: 0.6, rate: 0.9 + Math.random() * 0.25, delay: i * 0.035 });
    const { x, y } = this.sim.velocity;
    sound.setRoll(this.sim.touching && !this.finished ? Math.hypot(x, y) : 0);

    if (!run) return;
    for (; heard.coins < run.coins; heard.coins++) {
      // Coins taken in a row climb in pitch.
      const now = performance.now();
      heard.coinRow = now - heard.coinAt < 1200 ? Math.min(7, heard.coinRow + 1) : 0;
      heard.coinAt = now;
      sound.play('coin', { gain: 0.42, rate: 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][heard.coinRow] / 12) * 0.8 });
    }
    for (; heard.powerups < run.takenPowerups.size; heard.powerups++) sound.play('pickup', { gain: 0.45 });
  }

  /** The painting drifts slowly behind the level. */
  private moveScenery(): void {
    const { ground } = this.level;
    const view = this.cameras.main.worldView;
    const left = ground[0].x * PPM;
    const right = ground[ground.length - 1].x * PPM;
    this.scenery.show((view.centerX - left) / (right - left), 0.35 - view.centerY / (30 * PPM));
  }

  /** Aims by holding and letting go, just like a person, so the idle screen teaches the game. */
  private letRobotPlay(): void {
    const { robot } = this;
    if (!robot || this.finished) return;
    if (robot.plan) {
      const aim = this.aim.current(performance.now());
      if (!aim || Math.abs(aim.angleDeg - robot.plan.angle) > 3) return;
      this.aim.release('key', performance.now());
      this.jump(aim.angleDeg, aim.dir);
      robot.plan = null;
      robot.thinking = null;
      return;
    }
    if (!robot.thinking && !robot.player.ready) return;
    robot.thinking ??= robot.player.think();
    const step = robot.thinking.next();
    if (!step.done) return;
    robot.plan = step.value;
    this.aim.press('key', step.value.dir);
  }

  /** Starts rating a release. It has to begin before the jump changes anything. */
  private rate(angleDeg: number, dir: Dir, rising: boolean): void {
    this.workOutTiming(Infinity);
    if (!this.solo || !this.solo.world.canJump()) return;
    this.rating = rateRelease(this.solo, angleDeg, dir, rising);
    this.workOutTiming(0);
  }

  /** Works for about this long, and always at least one step. */
  private workOutTiming(budgetMs: number): void {
    const start = performance.now();
    while (this.rating) {
      const { done, value } = this.rating.next();
      if (done) {
        this.rating = null;
        if (value === null) return;
        this.timings.push(value);
        this.combo.add(value);
        this.showCombo(value);
      }
      if (performance.now() - start >= budgetMs) return;
    }
  }

  /** Perfect jumps in a row make the ball glow and the music brighter. They do not change the score. */
  private showCombo(timing: Timing): void {
    const { row } = this.combo;
    this.fx.setCombo(row);
    sound.setCombo(row);
    if (this.finished) return;
    this.notice = { text: row > 1 ? `Perfect jump. Combo ${row}` : timingText(timing), until: performance.now() + TIMING_SHOWN_MS };
    if (timing === 0) this.fx.perfect(this.sim.drawPosition, row);
    if (row >= COMBO_GOAL) this.tutorial?.on('combo');
  }

  private jump(angleDeg: number, dir: Dir): boolean {
    const powered = this.sim.powerArmed;
    if (!this.sim.jump(angleDeg, dir)) return false;
    if (powered) this.tutorial?.on('powerball');
    sound.play('jump', { gain: 0.4 });
    return true;
  }

  /** Page code, with keys drawn as keys. Key names come from a fixed list, so they are safe to place in the page. */
  private hintText(holding: boolean, touch: boolean): string {
    const key = (action: Action) => `<kbd>${controls.label(action)}</kbd>`;
    if (holding && !touch) return `Press ${key('cancel')} to cancel`;
    if (this.notice && this.notice.until > performance.now()) return this.notice.text;
    const on = this.armed().map((id) => POWERUPS[id].name);
    if (on.length) return `${on.join(' and ')} on`;
    if (this.setup.party) {
      const waiting = this.partyHint(this.setup.party);
      if (waiting) return waiting;
    }
    if (this.combo.row > 1 && !this.finished) return `Combo ${this.combo.row}`;
    const starting = !this.tutorial && this.sim.jumps === 0 && !this.finished && !touch;
    return starting ? `Hold ${key('left')} or ${key('right')} to aim, let go to jump` : '';
  }

  private showStats(): void {
    const { run, setup } = this;
    if (!run || this.tutorial) {
      setText(this.info, `Jumps ${this.sim.jumps}`);
      return;
    }
    const { coins } = run;
    const { jumps } = this.sim;
    // In turns the clock runs only while someone is choosing a jump.
    const clockOff = setup.party?.run.turn != null && run.secondsLeft === 0;
    const stats = {
      level: setup.number, coins, jumps, time: clockOff ? '-' : Math.ceil(run.secondsLeft), score: levelScore(coins - setup.owed, jumps),
    };
    for (const [name, value] of Object.entries(stats)) {
      setText(this.info.querySelector(`[data-stat=${name}]`)!, String(value));
    }
    this.info.toggleAttribute('data-hurry', !clockOff && run.secondsLeft <= (setup.party?.run.turn != null ? 5 : 10));
  }

  /** Powers switched on and waiting for the next jump or landing. */
  private armed(): PowerupId[] {
    return [...(this.sim.powerArmed ? ['powerball' as const] : []), ...(this.sim.bounceArmed ? ['superBounce' as const] : [])];
  }

  private showPowers(): void {
    const { run } = this;
    const held = run && !this.finished ? POWER_ORDER.filter((id) => run.count(id) > 0) : [];
    const shown = held.map((id) => `${id}${run!.count(id)}`).join();
    if (shown === this.powersShown) return;
    this.powersShown = shown;
    this.powers.innerHTML = held.map((id) => {
      const { name, color: fill } = POWERUPS[id];
      const count = run!.count(id);
      return `<button type="button" tabindex="-1" data-power="${id}" style="--power:${fill}" aria-label="${name}, ${count}">
        ${powerPic[id]()}<kbd>${controls.label(id)}</kbd>${count > 1 ? `<b>${count}</b>` : ''}</button>`;
    }).join('');
  }

  private usePower(id: PowerupId): void {
    const { run } = this;
    if (!run || this.finished || !run.count(id)) return;
    const from = this.sim.drawPosition;
    if (run.use(id)) {
      // In a room the server says when it worked.
      if (!this.setup.party) this.showPower(id, this.sim.drawPosition, from);
      sound.play(POWER_SOUNDS[id], { gain: 0.5, rate: id === 'double' ? 1.2 : 1 });
      // The other two count when they go off.
      if (id !== 'powerball' && id !== 'superBounce') this.tutorial?.on(id);
      return;
    }
    this.notice = { text: POWERUPS[id].whyNot, until: performance.now() + 1800 };
  }

  private showPower(id: PowerupId, at: Vec, from: Vec): void {
    this.fx.use(id, at, from);
    const flash = document.createElement('div');
    flash.className = 'power-flash';
    flash.style.setProperty('--power', POWERUPS[id].color);
    flash.addEventListener('animationend', () => flash.remove());
    // Replacing the last one also clears any that never got to play.
    this.hud.querySelector('.power-flash')?.remove();
    this.hud.append(flash);
  }

  private shake(strength: number): void {
    if (!reducedMotion()) this.cameras.main.shake(160, strength);
  }

  /** Shows an emoji over a player's ball. */
  showEmoji(id: number, n: number): void {
    this.partyView?.emoji(id, n);
  }

  /** What to wait for, or nothing when it is time to jump. */
  private partyHint({ run, members }: PartySetup): string {
    if (this.finished || run.turn === null) return '';
    if (run.turn !== run.me) return `${members.find((m) => m.id === run.turn)?.name ?? 'Someone'} is jumping`;
    const left = run.mine?.state.turns ?? 0;
    return run.secondsLeft > 0 ? `Your turn. ${left === 1 ? 'Last jump' : `${left} jumps left`}` : '';
  }

  /** Everyone's score, best first. */
  private showPlayers({ run, members }: PartySetup): void {
    const rows = run.balls
      .map(({ id, state }) => ({ id, name: members.find((m) => m.id === id)?.name ?? '', ball: members.find((m) => m.id === id)?.ball ?? 'red', won: state.status === 1, score: levelScore(state.coins, state.jumps) }))
      .sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score);
    const shown = JSON.stringify([rows, run.turn]);
    if (shown === this.playersShown) return;
    this.playersShown = shown;
    // Names hold only letters, digits and spaces, so they are safe to place in the page.
    this.players.innerHTML = rows.map((r) => `<li${r.id === run.me ? ' data-me' : ''}${r.id === run.turn ? ' data-turn' : ''}>
      <i style="background:${ballById(r.ball).main}"></i><span>${r.name}</span>${r.won ? '<em>★</em>' : ''}<b>${r.score}</b></li>`).join('');
  }

  private finish(run: RunLike): void {
    this.finished = true;
    this.workOutTiming(Infinity);
    this.aim.cancel();
    const won = run.status === 'won';
    if (won) {
      sound.play('pickup', { gain: 0.5 });
      sound.play('win', { gain: 0.6, delay: STAR_TAKE_SECONDS });
      this.notice = { text: 'Star collected!', until: Infinity };
    } else {
      sound.play('lose', { gain: 0.6 });
    }
    // The server says when everyone is done.
    if (!this.solo) return;
    this.time.delayedCall(won ? FINISH_PAUSE_MS : TIME_UP_PAUSE_MS, () => this.game.events.emit('level-done', this.solo, this.timings, this.extras));
  }

  /** For the player card. */
  get extras(): RunExtras {
    return { combo: this.combo, arc: this.bestArc.path };
  }

  /** The player chose to cancel, unlike losing focus. */
  private cancelJump(): void {
    if (this.aim.waiting || this.aim.current(performance.now()) !== null) this.tutorial?.on('cancel');
    this.pressed = null;
    this.aim.cancel();
  }

  private addInput(): void {
    const start = (source: AimSource, dir: Dir) => {
      if (this.finished || this.setup.demo || this.watching || this.tutorial?.step === 'keys') return;
      this.pressed = { at: performance.now(), dir, inAir: !this.sim.canJump() };
      this.aim.press(source, dir);
    };
    const finish = (source: AimSource) => {
      const now = performance.now();
      const rising = this.aim.rising(now);
      const shot = this.aim.release(source, now);
      const { pressed } = this;
      this.pressed = null;
      if (shot) {
        this.rate(shot.angleDeg, shot.dir, rising);
        if (this.jump(shot.angleDeg, shot.dir)) this.tutorial?.on('jump');
      } else if (pressed?.inAir && performance.now() - pressed.at < TAP_MS) {
        if (this.run?.doubleJump(pressed.dir)) {
          sound.play('jump', { gain: 0.5, rate: 1.2 });
          this.tutorial?.on('double');
          if (!this.setup.party) this.showPower('double', this.sim.drawPosition, this.sim.drawPosition);
        }
      }
    };

    let holdingPointer: number | null = null;
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // A second finger must not take over, or release, the aim held by the first.
      if (pointer.button !== 0 || holdingPointer !== null) return;
      holdingPointer = pointer.id;
      const at = pointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      start('pointer', at.x < this.ball.x ? -1 : 1);
    });
    const lift = (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || pointer.id !== holdingPointer) return;
      holdingPointer = null;
      finish('pointer');
    };
    this.input.on('pointerup', lift);
    this.input.on('pointerupoutside', lift);

    const keys = this.input.keyboard!;
    let heldKey: string | null = null;
    keys.on('keydown', (event: KeyboardEvent) => {
      const action = event.ctrlKey || event.metaKey || event.altKey ? null : controls.actionFor(event.code);
      if (!action || this.finished) return;
      // Stops Space or Enter from also pressing a button. Typing initials comes after the level is finished.
      event.preventDefault();
      if (event.repeat) return;
      this.hud.removeAttribute('data-touch');
      if (action === 'left' || action === 'right') {
        if (heldKey) return;
        heldKey = event.code;
        start('key', action === 'left' ? -1 : 1);
      } else if (action === 'cancel') {
        this.cancelJump();
      } else if (action !== 'sound') {
        this.usePower(action);
      }
    });
    keys.on('keyup', (event: KeyboardEvent) => {
      if (event.code !== heldKey) return;
      heldKey = null;
      finish('key');
    });
    const onBlur = () => {
      heldKey = null;
      holdingPointer = null;
      this.aim.cancel();
    };
    this.game.events.on('blur', onBlur);
    this.events.once('shutdown', () => this.game.events.off('blur', onBlur));
  }

  /** One in each top corner, so whichever hand is free can reach it. */
  private addCancelButtons(): void {
    this.cancelButtons = (['left', 'right'] as const).map((side) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hud-cancel';
      button.style[side] = '14px';
      button.tabIndex = -1;
      button.setAttribute('aria-label', 'Cancel jump');
      button.textContent = '\u2715';
      this.hud.append(button);
      return button;
    });

    // Tapping a button cancels, and so does sliding the holding finger or mouse onto one.
    const onPointer = (event: PointerEvent) => {
      if (event.type === 'pointerdown') this.hud.toggleAttribute('data-touch', event.pointerType === 'touch');
      const under = document.elementFromPoint(event.clientX, event.clientY);
      if (this.cancelButtons.some((button) => button === under)) this.cancelJump();
    };
    const onLost = () => this.aim.cancel();
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('pointermove', onPointer, true);
    window.addEventListener('pointercancel', onLost, true);
    this.events.once('shutdown', () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('pointermove', onPointer, true);
      window.removeEventListener('pointercancel', onLost, true);
    });
  }

  private fitCamera(): void {
    const camera = this.cameras.main;
    if (this.watching) return;
    camera.setZoom(Math.min(this.scale.height / VIEW_HEIGHT, this.scale.width / VIEW_WIDTH) / PPM);
    const { ground } = this.level;
    const left = ground[0].x - PAST_END;
    camera.setBounds(left * PPM, -TALL * PPM, (ground[ground.length - 1].x + PAST_END - left) * PPM, 2 * TALL * PPM);
    camera.startFollow(this.ball.body, false, 0.12, 0.12, 0, 1.5 * PPM);
  }

  private get watching(): boolean {
    return this.setup.party?.watch === true;
  }

  /** Follows the first balls, and steps back when they spread out. */
  private watchRace(deltaMs: number): void {
    const { run } = this.setup.party!;
    const camera = this.cameras.main;
    const balls = run.balls.filter((b) => !b.gone);
    const { ground, star, spawn } = run.level;
    const land = { left: ground[0].x, right: ground[ground.length - 1].x };
    const to = frameRace(balls.length || run.balls.length ? balls : [spawn], star, this.scale.width / this.scale.height, land);
    const now = this.watched ?? to;
    const step = 1 - Math.exp(-deltaMs / 350);
    this.watched = { x: now.x + (to.x - now.x) * step, y: now.y + (to.y - now.y) * step, height: now.height + (to.height - now.height) * step };
    camera.setZoom(this.scale.height / this.watched.height / PPM);
    camera.centerOn(this.watched.x * PPM, -this.watched.y * PPM);
  }

  private drawTerrain(): void {
    const points = this.level.ground.map((p) => new Phaser.Math.Vector2(p.x * PPM, -p.y * PPM));
    const floor = 60 * PPM;
    const first = points[0];
    const last = points[points.length - 1];
    // Layers of earth, each a little darker, that follow the shape of the land.
    [0, 0.55, 1.5, 3.2].forEach((depth, i) => {
      const down = depth * PPM;
      this.terrain.fillStyle(shade(this.place.ground, 1 - i * 0.11));
      this.terrain.fillPoints(
        [
          new Phaser.Math.Vector2(first.x - 40 * PPM, floor),
          new Phaser.Math.Vector2(first.x - 40 * PPM, first.y + down),
          ...points.map((p) => new Phaser.Math.Vector2(p.x, p.y + down)),
          new Phaser.Math.Vector2(last.x + 40 * PPM, last.y + down),
          new Phaser.Math.Vector2(last.x + 40 * PPM, floor),
        ],
        true,
      );
    });
    this.drawStones();
    this.terrain.lineStyle(5, color(this.place.edge));
    this.terrain.strokePoints(points);
  }

  /** Stones set in the earth, in the same spots every time. */
  private drawStones(): void {
    const { ground } = this.level;
    for (let i = 1, n = 0; i < ground.length; i++) {
      const a = ground[i - 1];
      const b = ground[i];
      for (let x = a.x + 0.7; x < b.x - 0.7; x += 0.9, n++) {
        const spot = (k: number) => Math.abs(Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1;
        if (spot(1) < 0.35) continue;
        const y = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) - 0.6 - spot(2) * 3;
        const wide = 0.12 + spot(3) * 0.3;
        this.terrain.fillStyle(shade(this.place.ground, spot(4) < 0.5 ? 0.72 : 1.22));
        this.terrain.fillEllipse(x * PPM, -y * PPM, wide * PPM, wide * 0.6 * PPM);
      }
    }
  }

  private drawGuide(): void {
    this.guide.clear();
    if (this.aim.waiting) {
      // A press is held: show it was noticed while the ball settles.
      this.guide.lineStyle(1.25, 0xffffff, 0.6);
      this.guide.strokeCircle(this.ball.x, this.ball.y, BALL_RADIUS * PPM * 1.5);
    }
    const aim = this.aim.current(performance.now());
    if (!aim) return;

    const { x, y } = this.ball;
    const a = (aim.angleDeg * Math.PI) / 180;
    const tip = { x: x + Math.cos(a) * aim.dir * 1.5 * PPM, y: y - Math.sin(a) * 1.5 * PPM };
    this.guide.lineStyle(1.5, 0xffffff, 0.9);
    this.guide.lineBetween(x, y, tip.x, tip.y);
    this.guide.fillStyle(0xffffff);
    this.guide.fillCircle(tip.x, tip.y, 2.5);

    if (this.difficulty === 'hard') return;
    this.guide.lineStyle(1.25, 0xffffff, 0.75);
    for (const [from, to] of dashes(visiblePath(this.sim.predict(aim.angleDeg, aim.dir), this.difficulty))) {
      this.guide.lineBetween(from.x * PPM, -from.y * PPM, to.x * PPM, -to.y * PPM);
    }
  }

  /** Which way the wind blows, with one arrow for each step of strength. */
  private windBadge(): string {
    const { wind } = this.surface;
    if (wind === 0) return '';
    const arrow = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
    const side = wind > 0 ? 'right' : 'left';
    return `<div class="hud-wind" data-side="${side}" role="img" aria-label="Wind blows ${side}">Wind<span>${arrow.repeat(Math.ceil(Math.abs(wind) / 2))}</span></div>`;
  }

  private addHud(): void {
    this.hud = document.createElement('div');
    this.hud.className = 'hud';
    this.hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-info">${this.tutorial ? '' : STATS}</div>
        ${this.windBadge()}
        <div class="hud-hint"></div>
      </div>
      <div class="hud-lesson" aria-live="polite"></div>
      <button type="button" class="hud-home">Menu</button>
      <button type="button" class="hud-sound"></button>
      <ol class="hud-players"></ol>
      <div class="hud-powers" data-side="${this.setup.side}"></div>`;
    // Until the first press, guess from the device. After that, follow what the player uses.
    this.hud.toggleAttribute('data-touch', matchMedia('(pointer: coarse)').matches);
    this.hud.toggleAttribute('data-demo', this.setup.demo);
    this.hud.toggleAttribute('data-watch', this.watching);
    document.body.append(this.hud);
    sound.bind(this.hud.querySelector('.hud-sound')!);
    this.info = this.hud.querySelector('.hud-info')!;
    this.hint = this.hud.querySelector('.hud-hint')!;
    this.lesson = this.hud.querySelector('.hud-lesson')!;
    this.powers = this.hud.querySelector('.hud-powers')!;
    this.players = this.hud.querySelector('.hud-players')!;
    this.powersShown = '';
    this.playersShown = '';
    this.hintShown = '';
    // On press, not click: a second finger must work while the first one is aiming.
    this.powers.addEventListener('pointerdown', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-power]');
      if (button) this.usePower(button.dataset.power as PowerupId);
    });
    if (this.tutorial) {
      const { tutorial } = this;
      this.hud.toggleAttribute('data-tutorial', true);
      this.lesson.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest('button');
        if (button?.hasAttribute('data-skip')) tutorial.skip();
        else if (button) this.game.events.emit('menu', 'levels');
      });
      // The names of the keys are on the power buttons too, so draw those again.
      this.keyPicker = new KeyPicker(() => (this.powersShown = ''), () => tutorial.on('keys'));
      this.hud.append(this.keyPicker.root);
    }
    this.hud.querySelector('.hud-home')!.addEventListener('click', () => this.game.events.emit('menu'));
  }
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** The same color, darker below 1 and lighter above it. */
function shade(hex: string, amount: number): number {
  const c = color(hex);
  const part = (shift: number) => Math.min(255, Math.round(((c >> shift) & 255) * amount)) << shift;
  return part(16) | part(8) | part(0);
}
