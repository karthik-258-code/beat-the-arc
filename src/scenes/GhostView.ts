import type * as Phaser from 'phaser';
import { BALL_RADIUS, PIXELS_PER_METER as PPM } from '../sim/constants';
import { ghostAt, type Ghost } from '../sim/ghosts';

const LEAVE_MS = 500;

/** The run to beat, playing beside the player as a pale ball with its name and score. */
export class GhostView {
  private readonly body: Phaser.GameObjects.Container;
  private leaving = false;

  constructor(private readonly scene: Phaser.Scene, private readonly ghost: Ghost) {
    const r = BALL_RADIUS * PPM;
    const label = scene.add.text(0, -r - 5, `${ghost.name || 'Best run'} ${ghost.score}`, {
      fontFamily: '"Barlow Condensed", sans-serif', fontStyle: '700', fontSize: '15px', color: '#ffffff', stroke: '#14181d', strokeThickness: 3,
    }).setOrigin(0.5, 1).setResolution(3);
    this.body = scene.add.container(0, 0, [
      scene.add.circle(0, 0, r, 0xffffff, 0.35).setStrokeStyle(2, 0xffffff, 0.9),
      label,
    ]).setAlpha(0.8);
  }

  show(seconds: number): void {
    if (this.leaving) return;
    const p = ghostAt(this.ghost, seconds);
    if (p) {
      this.body.setPosition(p.x * PPM, -p.y * PPM);
      return;
    }
    this.leaving = true;
    this.scene.tweens.add({ targets: this.body, alpha: 0, duration: LEAVE_MS });
  }
}
