import * as Phaser from 'phaser';
import { testHill } from '../levels/testHill';
import { jumpVelocity } from '../sim/aim';
import { AimInput, type AimSource } from '../sim/aimInput';
import { BALL_RADIUS, BASE_JUMP_SPEED, PIXELS_PER_METER as PPM, type Dir } from '../sim/constants';
import { predictPath, visiblePath, type Difficulty } from '../sim/preview';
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
  private ball!: Phaser.GameObjects.Container;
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

    const r = BALL_RADIUS * PPM;
    this.ball = this.add.container(0, 0, [
      this.add.circle(0, 0, r, 0xff8a3d),
      this.add.rectangle(0, 0, r * 2, 5, 0x7a2e0b),
      this.add.circle(0, 0, r * 0.35, 0xffe3c2),
    ]);

    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);
    this.addHud();
    this.addInput();
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this);
      this.hud.remove();
    });
  }

  update(_time: number, delta: number): void {
    this.sim.advance(delta);
    if (!this.sim.canJump()) this.aim.cancel();

    const p = this.sim.drawPosition;
    this.ball.setPosition(p.x * PPM, -p.y * PPM);
    this.ball.setRotation(-this.sim.rotation);
    this.drawGuide();
    this.hud.textContent =
      `Hold to aim, release to jump  |  Jumps: ${this.sim.jumps}  |  ` +
      `Path: ${this.difficulty} (1 easy, 2 medium, 3 hard)  |  R: restart`;
  }

  private addInput(): void {
    const start = (source: AimSource, dir: Dir) =>
      this.aim.press(source, dir, performance.now(), this.sim.canJump());
    const finish = (source: AimSource) => {
      const shot = this.aim.release(source, performance.now());
      if (shot) this.sim.jump(shot.angleDeg, shot.dir);
    };

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const at = pointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      start('pointer', at.x < this.ball.x ? -1 : 1);
    });
    this.input.on('pointerup', () => finish('pointer'));
    this.input.on('pointerupoutside', () => finish('pointer'));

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
      this.aim.cancel();
    };
    this.game.events.on('blur', onBlur);
    this.events.once('shutdown', () => this.game.events.off('blur', onBlur));
  }

  private fitCamera(): void {
    const camera = this.cameras.main;
    camera.setZoom(this.scale.height / (VIEW_HEIGHT * PPM));
    camera.startFollow(this.ball, false, 0.12, 0.12, 0, 1.5 * PPM);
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
    this.terrain.lineStyle(6, 0x9be28f);
    this.terrain.strokePoints(points);
  }

  private drawGuide(): void {
    this.guide.clear();
    const aim = this.aim.current(performance.now());
    if (!aim) return;

    const from = this.sim.position;
    const v = jumpVelocity(aim.angleDeg, aim.dir, BASE_JUMP_SPEED);
    const tip = { x: from.x + (v.x / BASE_JUMP_SPEED) * 1.5, y: from.y + (v.y / BASE_JUMP_SPEED) * 1.5 };
    this.guide.lineStyle(6, 0xffffff);
    this.guide.lineBetween(from.x * PPM, -from.y * PPM, tip.x * PPM, -tip.y * PPM);
    this.guide.fillStyle(0xffffff);
    this.guide.fillCircle(tip.x * PPM, -tip.y * PPM, 7);

    const path = visiblePath(predictPath(from, v, testHill.ground), this.difficulty);
    this.guide.lineStyle(4, 0xffd166);
    // Three steps drawn, three skipped: one dash each.
    for (let i = 0; i + 3 < path.length; i += 6) {
      const a = path[i];
      const b = path[i + 3];
      this.guide.lineBetween(a.x * PPM, -a.y * PPM, b.x * PPM, -b.y * PPM);
    }
  }

  private addHud(): void {
    this.hud = document.createElement('div');
    this.hud.style.cssText =
      'position:fixed;top:12px;left:12px;right:12px;color:#fff;font:16px system-ui,sans-serif;pointer-events:none';
    document.body.append(this.hud);
  }
}
