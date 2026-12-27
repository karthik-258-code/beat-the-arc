import * as Phaser from 'phaser';
import { BallView } from './BallView';
import { LevelView } from './LevelView';
import { PlaceView } from './PlaceView';
import { level1 } from '../levels/level1';
import { testHill, type Level } from '../levels/testHill';
import { AimInput, type AimSource } from '../sim/aimInput';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Dir } from '../sim/constants';
import { dashes, visiblePath, type Difficulty } from '../sim/preview';
import { Tutorial, type TutorialStep } from '../sim/tutorial';
import { COIN_VALUE, JUMP_COST, LevelRun } from '../sim/levelRun';
import { SURFACES, type Surface } from '../sim/surface';
import { BallWorld } from '../sim/world';
import type { GameChoice } from '../menu/Menu';
import { ballById } from '../theme/balls';
import { placeById, type PlaceStyle } from '../theme/places';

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
const STATS = [['coins', 'Coins'], ['jumps', 'Jumps'], ['time', 'Time'], ['score', 'Score']]
  .map(([id, name]) => `<span class="stat-${id}">${name} <b data-stat="${id}"></b></span>`).join('');
const color = (hex: string) => parseInt(hex.slice(1), 16);
const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export class PlayScene extends Phaser.Scene {
  /** Null in the tutorial, which has no goal or clock. */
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
  private finished = false;
  private choice!: GameChoice;
  private place!: PlaceStyle;
  private surface!: Surface;
  private placeView!: PlaceView;
  private tutorial: Tutorial | null = null;

  constructor() {
    super('play');
  }

  init(choice: GameChoice): void {
    this.choice = choice;
    this.difficulty = choice.difficulty;
    this.place = placeById(choice.place);
    this.surface = SURFACES[choice.place];
    this.tutorial = choice.tutorial ? new Tutorial() : null;
    this.run = choice.tutorial ? null : new LevelRun(level1, this.surface);
    this.level = this.run?.level ?? testHill;
    this.finished = false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(this.place.skyTop);
    this.sim = this.run?.world ?? new BallWorld(testHill, this.surface);
    this.aim = new AimInput();
    this.terrain = this.add.graphics();
    this.drawTerrain();

    this.levelView = this.run && new LevelView(this, this.run);
    this.ball = new BallView(this, this.level.ground, ballById(this.choice.ball));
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
    setText(this.hint, holding && !touch ? 'Press Esc to cancel' : '');
    this.showStats();
    if (this.tutorial) setText(this.lesson, LESSONS[this.tutorial.step][touch ? 'touch' : 'keys']);
  }

  private showStats(): void {
    const { run } = this;
    if (!run) {
      setText(this.info, `Jumps ${this.sim.jumps}`);
      return;
    }
    const stats = { coins: run.coins, jumps: this.sim.jumps, time: Math.ceil(run.secondsLeft), score: run.score };
    for (const [name, value] of Object.entries(stats)) {
      setText(this.info.querySelector(`[data-stat=${name}]`)!, String(value));
    }
    this.info.toggleAttribute('data-hurry', run.secondsLeft <= 10);
  }

  private finish(run: LevelRun): void {
    this.finished = true;
    this.aim.cancel();
    const won = run.status === 'won';
    if (won) this.game.events.emit('coins', run.coins);
    const panel = this.hud.querySelector<HTMLElement>('.hud-result')!;
    panel.innerHTML = `
      <h2>${won ? 'Level 1 complete' : 'Time is up'}</h2>
      ${won ? '' : '<p>You did not reach the star, so the coins from this level are lost.</p>'}
      <dl>
        <div><dt>Coins ${run.coins}</dt><dd>${run.coins * COIN_VALUE}</dd></div>
        <div><dt>Jumps ${this.sim.jumps}</dt><dd>${this.sim.jumps ? `-${this.sim.jumps * JUMP_COST}` : 0}</dd></div>
        <div class="total"><dt>Score</dt><dd>${run.score}</dd></div>
      </dl>
      <div class="hud-result-actions">
        <button type="button" data-do="menu">Menu</button>
        <button type="button" data-do="again">Play again</button>
      </div>`;
    panel.hidden = false;
    panel.querySelector('[data-do=menu]')!.addEventListener('click', () => this.game.events.emit('menu'));
    const again = panel.querySelector<HTMLButtonElement>('[data-do=again]')!;
    again.addEventListener('click', () => this.scene.restart(this.choice));
    again.focus();
  }

  /** The player chose to cancel, unlike losing focus. */
  private cancelJump(): void {
    if (this.aim.waiting || this.aim.current(performance.now()) !== null) this.tutorial?.on('cancel');
    this.aim.cancel();
  }

  private addInput(): void {
    const start = (source: AimSource, dir: Dir) => {
      if (!this.finished) this.aim.press(source, dir);
    };
    const finish = (source: AimSource) => {
      const shot = this.aim.release(source, performance.now());
      if (shot && this.sim.jump(shot.angleDeg, shot.dir)) this.tutorial?.on('jump');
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
      } else if (['1', '2', '3'].includes(event.key)) {
        this.difficulty = DIFFICULTIES[Number(event.key) - 1];
      } else if (event.key === 'Escape') {
        this.cancelJump();
      } else if (event.key.toLowerCase() === 'r') {
        this.scene.restart(this.choice);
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
      <section class="hud-result" aria-label="Result" hidden></section>`;
    // Until the first press, guess from the device. After that, follow what the player uses.
    this.hud.toggleAttribute('data-touch', matchMedia('(pointer: coarse)').matches);
    document.body.append(this.hud);
    this.info = this.hud.querySelector('.hud-info')!;
    this.hint = this.hud.querySelector('.hud-hint')!;
    this.lesson = this.hud.querySelector('.hud-lesson')!;
    this.hud.querySelector('.hud-home')!.addEventListener('click', () => this.game.events.emit('menu'));
    this.hud.querySelector('.hud-next')!.addEventListener('click', () => this.game.events.emit('menu', 'levels'));
  }
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
