import * as Phaser from 'phaser';
import type { BallStyle } from '../theme/balls';
import { ART_SIZE, ballLight, ballSkin } from '../theme/ballArt';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';

const TEXTURE = 192;
const R = TEXTURE / 2 - 2;
const IN_GAME_SIZE = 80;

/**
 * The chosen ball. Its skin turns with it while the light and shade stay still,
 * which is what makes a rolling ball look solid.
 */
export class BallView {
  readonly body: Phaser.GameObjects.Container;
  /** Name of the texture, for effects that copy the ball. */
  readonly texture: string;
  private readonly skin: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly ground: Vec[];

  constructor(scene: Phaser.Scene, ground: Vec[], ball: BallStyle) {
    this.ground = ground;
    this.texture = `ball-skin-${ball.id}`;
    const skin = this.texture;
    const light = `ball-light-${ball.id}`;
    if (!scene.textures.exists(skin)) {
      scene.textures.addCanvas(skin, shrink(ballSkin(ball.id)));
      scene.textures.addCanvas(light, shrink(ballLight(ball.id)));
    }
    paint(scene, 'ball-shadow', drawShadow);

    const size = (BALL_RADIUS * 2 * PPM * ART_SIZE) / (ART_SIZE - 2);
    this.shadow = scene.add.image(0, 0, 'ball-shadow');
    this.skin = scene.add.image(0, 0, skin).setDisplaySize(size, size);
    this.body = scene.add.container(0, 0, [
      this.skin,
      scene.add.image(0, 0, light).setDisplaySize(size, size),
    ]);
  }

  get x(): number {
    return this.body.x;
  }

  get y(): number {
    return this.body.y;
  }

  setVisible(visible: boolean): void {
    this.body.setVisible(visible);
    if (!visible) this.shadow.setVisible(false);
  }

  show(p: Vec, rotation: number): void {
    this.body.setPosition(p.x * PPM, -p.y * PPM);
    this.skin.setRotation(-rotation);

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

/** The game shows the ball small. Shrinking it well once keeps it from looking jagged as it turns. */
function shrink(picture: HTMLCanvasElement): HTMLCanvasElement {
  const small = document.createElement('canvas');
  small.width = small.height = IN_GAME_SIZE;
  const c = small.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(picture, 0, 0, IN_GAME_SIZE, IN_GAME_SIZE);
  return small;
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
