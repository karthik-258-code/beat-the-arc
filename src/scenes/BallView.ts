import * as Phaser from 'phaser';
import type { BallStyle } from '../theme/balls';
import { drawBase, drawLight, drawMarkings } from '../theme/drawBall';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';

const TEXTURE = 192;
const R = TEXTURE / 2 - 2;

/**
 * The chosen ball. Its markings turn with it while the light and shade stay still,
 * which is what makes a rolling ball look solid.
 */
export class BallView {
  readonly body: Phaser.GameObjects.Container;
  private readonly markings: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly ground: Vec[];

  constructor(scene: Phaser.Scene, ground: Vec[], ball: BallStyle) {
    this.ground = ground;
    const base = `ball-base-${ball.id}`;
    const markings = `ball-markings-${ball.id}`;
    paint(scene, base, (c) => drawBase(c, R, ball));
    paint(scene, markings, (c) => drawMarkings(c, R, ball));
    paint(scene, 'ball-light', (c) => drawLight(c, R));
    paint(scene, 'ball-shadow', drawShadow);

    const scale = (BALL_RADIUS * PPM) / R;
    this.shadow = scene.add.image(0, 0, 'ball-shadow');
    this.markings = scene.add.image(0, 0, markings).setScale(scale);
    this.body = scene.add.container(0, 0, [
      scene.add.image(0, 0, base).setScale(scale),
      this.markings,
      scene.add.image(0, 0, 'ball-light').setScale(scale),
    ]);
  }

  get x(): number {
    return this.body.x;
  }

  get y(): number {
    return this.body.y;
  }

  show(p: Vec, rotation: number): void {
    this.body.setPosition(p.x * PPM, -p.y * PPM);
    this.markings.setRotation(-rotation);

    const below = groundBelow(this.ground, p);
    this.shadow.setVisible(below !== null);
    if (!below) return;
    // Higher ball: wider, fainter shadow.
    const height = Math.max(0, p.y - below.y - BALL_RADIUS);
    const width = BALL_RADIUS * 2 * PPM * (1 + height * 0.12);
    this.shadow
      .setPosition(p.x * PPM, -below.y * PPM)
      .setRotation(-below.slope)
      .setDisplaySize(width, width * 0.22)
      .setAlpha(0.55 / (1 + height));
  }
}

function groundBelow(ground: Vec[], p: Vec): { y: number; slope: number } | null {
  for (let i = 1; i < ground.length; i++) {
    const a = ground[i - 1];
    const b = ground[i];
    if (a.x === b.x || p.x < a.x || p.x > b.x) continue;
    const y = a.y + ((b.y - a.y) * (p.x - a.x)) / (b.x - a.x);
    return { y, slope: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return null;
}

function paint(scene: Phaser.Scene, key: string, draw: (c: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return; // kept across restarts
  const texture = scene.textures.createCanvas(key, TEXTURE, TEXTURE)!;
  const c = texture.getContext();
  c.translate(TEXTURE / 2, TEXTURE / 2);
  draw(c);
  texture.refresh();
}

function drawShadow(c: CanvasRenderingContext2D): void {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, 'rgba(0,0,0,.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.beginPath();
  c.arc(0, 0, R, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
}
