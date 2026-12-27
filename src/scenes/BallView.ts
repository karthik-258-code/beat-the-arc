import * as Phaser from 'phaser';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';

const TEXTURE = 192;
const R = TEXTURE / 2 - 2;

/**
 * A red rubber ball. The grooves turn with the ball while the light and shade stay still,
 * which is what makes a rolling ball look solid.
 */
export class BallView {
  readonly body: Phaser.GameObjects.Container;
  private readonly grooves: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly ground: Vec[];

  constructor(scene: Phaser.Scene, ground: Vec[]) {
    this.ground = ground;
    paint(scene, 'ball-base', drawBase);
    paint(scene, 'ball-grooves', drawGrooves);
    paint(scene, 'ball-light', drawLight);
    paint(scene, 'ball-shadow', drawShadow);

    const scale = (BALL_RADIUS * PPM) / R;
    this.shadow = scene.add.image(0, 0, 'ball-shadow');
    this.grooves = scene.add.image(0, 0, 'ball-grooves').setScale(scale);
    this.body = scene.add.container(0, 0, [
      scene.add.image(0, 0, 'ball-base').setScale(scale),
      this.grooves,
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
    this.grooves.setRotation(-rotation);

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

function disc(c: CanvasRenderingContext2D, fill: string | CanvasGradient): void {
  c.beginPath();
  c.arc(0, 0, R, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function drawBase(c: CanvasRenderingContext2D): void {
  const g = c.createRadialGradient(-R * 0.35, -R * 0.42, R * 0.05, 0, 0, R * 1.05);
  g.addColorStop(0, '#ff5a4a');
  g.addColorStop(0.35, '#e0261c');
  g.addColorStop(0.75, '#ad1310');
  g.addColorStop(1, '#6d0808');
  disc(c, g);
}

/** Molded seams of a rubber ball: a dark line with a thin lit edge beside it. */
function drawGrooves(c: CanvasRenderingContext2D): void {
  c.beginPath();
  c.arc(0, 0, R * 0.985, 0, Math.PI * 2);
  c.clip();
  const seams = () => {
    c.beginPath();
    c.ellipse(0, 0, R, R * 0.16, 0, 0, Math.PI);
    c.stroke();
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(0, side * R * 1.32, R, 0, Math.PI * 2);
      c.stroke();
    }
  };
  c.save();
  c.translate(0, 2);
  c.strokeStyle = 'rgba(255,150,135,.35)';
  c.lineWidth = 3;
  seams();
  c.restore();
  c.strokeStyle = 'rgba(70,4,4,.7)';
  c.lineWidth = 4;
  seams();
}

function drawLight(c: CanvasRenderingContext2D): void {
  // Darker toward the lower right edge.
  const shade = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.5, 0, 0, R);
  shade.addColorStop(0, 'rgba(40,0,0,0)');
  shade.addColorStop(1, 'rgba(40,0,0,.5)');
  disc(c, shade);
  // Light bounced up from the ground.
  const bounce = c.createRadialGradient(R * 0.1, R * 0.95, 0, R * 0.1, R * 0.95, R * 0.7);
  bounce.addColorStop(0, 'rgba(255,170,140,.28)');
  bounce.addColorStop(1, 'rgba(255,170,140,0)');
  disc(c, bounce);
  // Soft highlight, as on matte rubber rather than glass.
  const shine = c.createRadialGradient(-R * 0.4, -R * 0.48, 0, -R * 0.4, -R * 0.48, R * 0.5);
  shine.addColorStop(0, 'rgba(255,255,255,.75)');
  shine.addColorStop(0.25, 'rgba(255,240,235,.3)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  disc(c, shine);
}

function drawShadow(c: CanvasRenderingContext2D): void {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, 'rgba(0,0,0,.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  disc(c, g);
}
