import * as Phaser from 'phaser';
import { BallView } from './BallView';
import { LevelView } from './LevelView';
import { PlaceView } from './PlaceView';
import { testHill, type Level } from '../levels/testHill';
import { AimInput, type AimSource } from '../sim/aimInput';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Dir } from '../sim/constants';
import { dashes, visiblePath, type Difficulty } from '../sim/preview';
import { Tutorial, type TutorialStep } from '../sim/tutorial';
import { LevelRun, levelScore, type GoalLevel } from '../sim/levelRun';
import { SURFACES, type Surface } from '../sim/surface';
import { BallWorld } from '../sim/world';
import { applyUpgrades, type UpgradeLevels } from '../sim/upgrades';
import { ballById, type BallId } from '../theme/balls';
import type { Side } from '../menu/Menu';
import type { PowerupId } from '../sim/powerups';
import { icon, POWER_ORDER, POWERUPS } from '../theme/icons';
import { placeById, type PlaceId, type PlaceStyle } from '../theme/places';

/** At least this much of the world is shown each way, in meters. */
const VIEW_HEIGHT = 14;
const VIEW_WIDTH = 15;
/** What the tutorial says at each step, for keys or mouse and for touch. */
const LESSONS: Record<TutorialStep, { keys: string; touch: string }> = {
  hold: { keys: 'Hold the right arrow key, or hold the mouse to the right of the ball', touch: 'Hold your finger to the right of the ball' },
  release: { keys: 'The line shows your angle. Let go to jump', touch: 'The line shows your angle. Lift your finger to jump' },
  cancel: { keys: 'Now hold again, then press Esc to cancel', touch: 'Now hold again, then tap a cross to cancel' },
  done: { keys: 'You know everything you need', touch: 'You know everything you need' },
};
const STATS = [['level', 'Level'], ['coins', 'Coins'], ['jumps', 'Jumps'], ['time', 'Time'], ['score', 'Score']]
  .map(([id, name]) => `<span class="stat-${id}">${name} <b data-stat="${id}"></b></span>`).join('');
const color = (hex: string) => parseInt(hex.slice(1), 16);
/** A press shorter than this is a tap, which uses a held Double jump in the air. */
const TAP_MS = 250;
/** Lets the player see the ball reach the star before the result covers it. */
const FINISH_PAUSE_MS = 700;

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
  /** Screen edge for the power buttons. */
  side: Side;
};

export class PlayScene extends Phaser.Scene {
  private run: LevelRun | null = null;
  private level!: Level;
  private levelView: LevelView | null = null;
  private sim!: BallWorld;
  private aim!: AimInput;
  private difficulty: Difficulty = 'easy';
  private terrain!: Phaser.GameObjects.Graphics;
  private guide!: Phaser.GameObjects.Graphics;
  private ball!: BallView;
  private cancelButtons: HTMLButtonElement[] = [];
  private hud!: HTMLDivElement;
  private info!: HTMLElement;
  private hint!: HTMLElement;
  private lesson!: HTMLElement;
  private powers!: HTMLElement;
  /** What the power buttons show now, to rebuild them only on a change. */
  private powersShown = '';
  private finished = false;
  private pressed: { at: number; dir: Dir; inAir: boolean } | null = null;
  /** News about a power, shown for a moment. */
  private notice: { text: string; until: number } | null = null;
  private setup!: SceneSetup;
  private place!: PlaceStyle;
  private surface!: Surface;
  private placeView!: PlaceView;
  private tutorial: Tutorial | null = null;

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
    this.run = setup.level && new LevelRun(setup.level, surface, ball, setup.power);
    this.level = this.run?.level ?? testHill;
    this.finished = false;
    this.pressed = null;
    this.notice = null;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(this.place.skyTop);
    this.sim = this.run?.world ?? new BallWorld(testHill, this.surface);
    this.aim = new AimInput();
    this.terrain = this.add.graphics();
    this.drawTerrain();

    this.levelView = this.run && new LevelView(this, this.run);
    this.ball = new BallView(this, this.level.ground, ballById(this.setup.ball));
    this.placeView = new PlaceView(this, this.level.ground, this.place, this.surface);
    this.guide = this.add.graphics();

    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);
    this.addHud();
    this.addInput();
    this.addCancelButtons();
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this);
      this.hud.remove();
    });
  }

  update(_time: number, delta: number): void {
    (this.run ?? this.sim).advance(delta);
    if (this.run && this.run.status !== 'playing' && !this.finished) this.finish(this.run);
    this.levelView?.update(delta);
    this.aim.update(performance.now(), { settled: this.sim.settled, canJump: this.sim.canJump() });

    const p = this.sim.drawPosition;
    this.ball.show(p, this.sim.rotation);
    this.placeView.update(delta, p, this.sim.velocity, this.sim.touching);
    this.drawGuide();
    const swinging = this.aim.current(performance.now()) !== null;
    const holding = swinging || this.aim.waiting;
    if (swinging) this.tutorial?.on('aim');
    const touch = this.hud.hasAttribute('data-touch');
    this.hud.toggleAttribute('data-holding', holding);
    this.hud.toggleAttribute('data-learned', this.tutorial?.step === 'done');
    setText(this.hint, this.hintText(holding && !touch));
    this.showPowers();
    this.showStats();
    if (this.tutorial) setText(this.lesson, LESSONS[this.tutorial.step][touch ? 'touch' : 'keys']);
  }

  private hintText(canEscape: boolean): string {
    if (canEscape) return 'Press Esc to cancel';
    if (this.notice && this.notice.until > performance.now()) return this.notice.text;
    const on = this.armed().map((id) => POWERUPS[id].name);
    return on.length ? `${on.join(' and ')} on` : '';
  }

  private showStats(): void {
    const { run, setup } = this;
    if (!run) {
      setText(this.info, `Jumps ${this.sim.jumps}`);
      return;
    }
    const { coins } = run;
    const { jumps } = this.sim;
    const stats = {
      level: setup.number, coins, jumps, time: Math.ceil(run.secondsLeft), score: levelScore(coins - setup.owed, jumps),
    };
    for (const [name, value] of Object.entries(stats)) {
      setText(this.info.querySelector(`[data-stat=${name}]`)!, String(value));
    }
    this.info.toggleAttribute('data-hurry', run.secondsLeft <= 10);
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
      const { name, color: fill, path } = POWERUPS[id];
      const count = run!.count(id);
      return `<button type="button" tabindex="-1" data-power="${id}" style="--power:${fill}" aria-label="${name}, ${count}">
        ${icon(path, 32)}<kbd>${POWER_ORDER.indexOf(id) + 1}</kbd>${count > 1 ? `<b>${count}</b>` : ''}</button>`;
    }).join('');
  }

  private usePower(id: PowerupId): void {
    const { run } = this;
    if (!run || this.finished || !run.count(id) || run.use(id)) return;
    this.notice = { text: POWERUPS[id].whyNot, until: performance.now() + 1800 };
  }

  private finish(run: LevelRun): void {
    this.finished = true;
    this.aim.cancel();
    this.time.delayedCall(FINISH_PAUSE_MS, () => this.game.events.emit('level-done', run));
  }

  /** The player chose to cancel, unlike losing focus. */
  private cancelJump(): void {
    if (this.aim.waiting || this.aim.current(performance.now()) !== null) this.tutorial?.on('cancel');
    this.pressed = null;
    this.aim.cancel();
  }

  private addInput(): void {
    const start = (source: AimSource, dir: Dir) => {
      if (this.finished) return;
      this.pressed = { at: performance.now(), dir, inAir: !this.sim.canJump() };
      this.aim.press(source, dir);
    };
    const finish = (source: AimSource) => {
      const shot = this.aim.release(source, performance.now());
      const { pressed } = this;
      this.pressed = null;
      if (shot) {
        if (this.sim.jump(shot.angleDeg, shot.dir)) this.tutorial?.on('jump');
      } else if (pressed?.inAir && performance.now() - pressed.at < TAP_MS) {
        this.run?.doubleJump(pressed.dir);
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
      if (event.repeat) return;
      this.hud.removeAttribute('data-touch');
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (heldKey) return;
        heldKey = event.key;
        start('key', event.key === 'ArrowLeft' ? -1 : 1);
      } else if (POWER_ORDER[Number(event.key) - 1]) {
        this.usePower(POWER_ORDER[Number(event.key) - 1]);
      } else if (event.key === 'Escape') {
        this.cancelJump();
      }
    });
    keys.on('keyup', (event: KeyboardEvent) => {
      if (event.key !== heldKey) return;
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
    camera.setZoom(Math.min(this.scale.height / VIEW_HEIGHT, this.scale.width / VIEW_WIDTH) / PPM);
    camera.startFollow(this.ball.body, false, 0.12, 0.12, 0, 1.5 * PPM);
  }

  private drawTerrain(): void {
    const points = this.level.ground.map((p) => new Phaser.Math.Vector2(p.x * PPM, -p.y * PPM));
    const floor = 40 * PPM;
    const first = points[0];
    const last = points[points.length - 1];
    this.terrain.fillStyle(color(this.place.ground));
    this.terrain.fillPoints(
      [
        new Phaser.Math.Vector2(first.x - 40 * PPM, floor),
        new Phaser.Math.Vector2(first.x - 40 * PPM, first.y),
        ...points,
        new Phaser.Math.Vector2(last.x + 40 * PPM, last.y),
        new Phaser.Math.Vector2(last.x + 40 * PPM, floor),
      ],
      true,
    );
    this.terrain.lineStyle(5, color(this.place.edge));
    this.terrain.strokePoints(points);
  }

  private drawGuide(): void {
    this.guide.clear();
    if (this.aim.waiting) {
      // A press is held: show it was noticed while the ball settles.
      this.guide.lineStyle(1.25, 0xffffff, 0.6);
      this.guide.strokeCircle(this.ball.x, this.ball.y, BALL_RADIUS * PPM * 1.5);
    }
    this.armed().forEach((id, i) => {
      this.guide.lineStyle(3, color(POWERUPS[id].color));
      this.guide.strokeCircle(this.ball.x, this.ball.y, BALL_RADIUS * PPM * (1.25 + i * 0.25));
    });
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
        <div class="hud-info">${this.run ? STATS : ''}</div>
        ${this.windBadge()}
        <div class="hud-hint"></div>
      </div>
      <div class="hud-lesson" aria-live="polite"></div>
      <button type="button" class="hud-home">Menu</button>
      <button type="button" class="hud-next">Choose a level</button>
      <div class="hud-powers" data-side="${this.setup.side}"></div>`;
    // Until the first press, guess from the device. After that, follow what the player uses.
    this.hud.toggleAttribute('data-touch', matchMedia('(pointer: coarse)').matches);
    document.body.append(this.hud);
    this.info = this.hud.querySelector('.hud-info')!;
    this.hint = this.hud.querySelector('.hud-hint')!;
    this.lesson = this.hud.querySelector('.hud-lesson')!;
    this.powers = this.hud.querySelector('.hud-powers')!;
    this.powersShown = '';
    // On press, not click: a second finger must work while the first one is aiming.
    this.powers.addEventListener('pointerdown', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-power]');
      if (button) this.usePower(button.dataset.power as PowerupId);
    });
    this.hud.querySelector('.hud-home')!.addEventListener('click', () => this.game.events.emit('menu'));
    this.hud.querySelector('.hud-next')!.addEventListener('click', () => this.game.events.emit('menu', 'levels'));
  }
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
