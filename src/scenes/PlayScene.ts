import * as Phaser from 'phaser';
import { BallView } from './BallView';
import { testHill } from '../levels/testHill';
import { AimInput, type AimSource } from '../sim/aimInput';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Dir } from '../sim/constants';
import { dashes, visiblePath, type Difficulty } from '../sim/preview';
import { BallWorld } from '../sim/world';

/** Height of the world shown on screen, in meters. */
const VIEW_HEIGHT = 14;
const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export class PlayScene extends Phaser.Scene {
  private sim!: BallWorld;
  private aim!: AimInput;
  private difficulty: Difficulty = 'easy';
  private terrain!: Phaser.GameObjects.Graphics;
  private guide!: Phaser.GameObjects.Graphics;
  private ball!: BallView;
  private cancelButtons: HTMLButtonElement[] = [];
  private hud!: HTMLDivElement;

  constructor() {
    super('play');
  }

  create(): void {
    this.sim = new BallWorld(testHill);
    this.aim = new AimInput();
    this.terrain = this.add.graphics();
    this.guide = this.add.graphics();
    this.drawTerrain();

    this.ball = new BallView(this, testHill.ground);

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
    this.sim.advance(delta);
    this.aim.update(performance.now(), { settled: this.sim.settled, canJump: this.sim.canJump() });

    const p = this.sim.drawPosition;
    this.ball.show(p, this.sim.rotation);
    this.drawGuide();
    const aiming = this.aim.waiting || this.aim.current(performance.now()) !== null;
    for (const button of this.cancelButtons) button.style.opacity = aiming ? '1' : '0.35';
    this.hud.textContent =
      `Hold to aim, release to jump  |  Jumps: ${this.sim.jumps}  |  ` +
      `Path: ${this.difficulty} (1 easy, 2 medium, 3 hard)  |  R: restart`;
  }

  private addInput(): void {
    const start = (source: AimSource, dir: Dir) => this.aim.press(source, dir);
    const finish = (source: AimSource) => {
      const shot = this.aim.release(source, performance.now());
      if (shot) this.sim.jump(shot.angleDeg, shot.dir);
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
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (heldKey) return;
        heldKey = event.key;
        start('key', event.key === 'ArrowLeft' ? -1 : 1);
      } else if (['1', '2', '3'].includes(event.key)) {
        this.difficulty = DIFFICULTIES[Number(event.key) - 1];
      } else if (event.key === 'Escape') {
        this.aim.cancel();
      } else if (event.key.toLowerCase() === 'r') {
        this.scene.restart();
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
      button.tabIndex = -1;
      button.setAttribute('aria-label', 'Cancel jump');
      button.textContent = '\u2715';
      button.style.cssText =
        `position:fixed;top:14px;${side}:14px;width:64px;height:64px;border-radius:50%;` +
        'border:2px solid rgba(255,255,255,.85);background:rgba(16,26,43,.55);color:#fff;' +
        'font:26px system-ui,sans-serif;touch-action:none;user-select:none;cursor:pointer';
      document.body.append(button);
      return button;
    });

    // Tapping a button cancels, and so does sliding the holding finger or mouse onto one.
    const onPointer = (event: PointerEvent) => {
      const under = document.elementFromPoint(event.clientX, event.clientY);
      if (this.cancelButtons.some((button) => button === under)) this.aim.cancel();
    };
    const onLost = () => this.aim.cancel();
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('pointermove', onPointer, true);
    window.addEventListener('pointercancel', onLost, true);
    this.events.once('shutdown', () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('pointermove', onPointer, true);
      window.removeEventListener('pointercancel', onLost, true);
      for (const button of this.cancelButtons) button.remove();
    });
  }

  private fitCamera(): void {
    const camera = this.cameras.main;
    camera.setZoom(this.scale.height / (VIEW_HEIGHT * PPM));
    camera.startFollow(this.ball.body, false, 0.12, 0.12, 0, 1.5 * PPM);
  }

  private drawTerrain(): void {
    const points = testHill.ground.map((p) => new Phaser.Math.Vector2(p.x * PPM, -p.y * PPM));
    const floor = 40 * PPM;
    const first = points[0];
    const last = points[points.length - 1];
    this.terrain.fillStyle(0x2f6b57);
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
    this.terrain.lineStyle(3, 0x9be28f);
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

  private addHud(): void {
    this.hud = document.createElement('div');
    this.hud.style.cssText =
      'position:fixed;top:14px;left:96px;right:96px;text-align:center;color:#fff;font:15px system-ui,sans-serif;pointer-events:none';
    document.body.append(this.hud);
  }
}
