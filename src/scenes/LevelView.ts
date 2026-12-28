import * as Phaser from 'phaser';
import { PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';
import { POWERUP_RADIUS } from '../sim/powerups';
import { POWERUPS } from '../theme/icons';
import { powerImages } from '../theme/pictures';
import { COIN_RADIUS, STAR_RADIUS } from '../sim/levelRun';

import { reducedMotion } from './PowerFx';
import type { RunLike } from './runLike';

type Ctx = CanvasRenderingContext2D;

const CONFETTI = [0xffd23f, 0xff5a4a, 0x3f9bff, 0x37e08a, 0xff7ad0, 0xffffff];
export const STAR_TAKE_SECONDS = 0.75;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Grows as it jumps up, then shrinks into the ball. */
const starScale = (t: number) => (1 + Math.sin(t * Math.PI) * 0.7) * (1 - t ** 4 * 0.85);

/** Draws what a level adds to the land: buildings, coins, the star and flying debris. */
export class LevelView {
  private readonly blocks: Phaser.GameObjects.Image[] = [];
  private readonly coins: Phaser.GameObjects.Image[];
  private readonly powerups: Phaser.GameObjects.Image[];
  private readonly star: Phaser.GameObjects.Image;
  private readonly debris: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly confetti: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly starSize = STAR_RADIUS * 2.3 * PPM;
  /** Seconds since the ball reached the star. */
  private takenFor = 0;
  private time = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly run: RunLike) {
    paint(scene, 'block', 80, drawBlock);
    paint(scene, 'coin', 48, drawCoin);
    paint(scene, 'star', 128, drawStar);
    paint(scene, 'chip', 12, (c) => {
      c.fillStyle = '#c98b55';
      c.fillRect(-6, -4, 12, 8);
    });

    for (const _ of run.world.blocks) this.blocks.push(scene.add.image(0, 0, 'block').setDisplaySize(PPM, PPM));
    const coinSize = COIN_RADIUS * 2 * PPM;
    this.coins = run.level.coins.map((c) => scene.add.image(c.x * PPM, -c.y * PPM, 'coin').setDisplaySize(coinSize, coinSize));
    this.powerups = run.level.powerups.map((spot) => {
      const { color, path } = POWERUPS[spot.id];
      paint(scene, `powerup-${spot.id}`, 96, (c) => drawPowerup(c, color, path, powerImages[spot.id]));
      const size = POWERUP_RADIUS * 2.3 * PPM;
      return scene.add.image(spot.x * PPM, -spot.y * PPM, `powerup-${spot.id}`).setDisplaySize(size, size);
    });
    this.star = scene.add.image(run.level.star.x * PPM, -run.level.star.y * PPM, 'star').setDisplaySize(this.starSize, this.starSize);
    this.debris = scene.add.particles(0, 0, 'chip', {
      speed: { min: 60, max: 300 }, gravityY: 700, lifespan: 800,
      rotate: { start: 0, end: 540 }, scale: { start: 1, end: 0.4 }, emitting: false,
    });
    paint(scene, 'spark', 24, drawSpark);
    this.sparks = scene.add.particles(0, 0, 'spark', {
      speed: { min: 80, max: 420 }, gravityY: 260, lifespan: { min: 500, max: 1000 },
      rotate: { start: 0, end: 360 }, scale: { start: 1.1, end: 0 }, emitting: false,
    });
    paint(scene, 'paper', 12, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(-5, -3, 10, 6);
    });
    this.confetti = scene.add.particles(0, 0, 'paper', {
      tint: CONFETTI, speed: { min: 180, max: 520 }, angle: { min: 215, max: 325 }, gravityY: 620, lifespan: { min: 900, max: 1500 },
      rotate: { start: 0, end: 900 }, scale: { start: 1, end: 0.6 }, emitting: false,
    });
  }

  /** Returns how many blocks just broke. */
  update(deltaMs: number): number {
    this.time += deltaMs / 1000;
    const { world, level, taken, takenPowerups } = this.run;

    const smashed = world.takeSmashed();
    for (const b of smashed) this.debris.explode(10, b.x * PPM, -b.y * PPM);
    const standing = world.blocks;
    this.blocks.forEach((image, i) => {
      const block = standing[i];
      image.setVisible(block !== undefined);
      if (block) image.setPosition(block.x * PPM, -block.y * PPM).setRotation(-block.angle);
    });

    this.float(this.coins, level.coins, taken, 0.05, 5);
    this.float(this.powerups, level.powerups, takenPowerups, 0.12, 14);
    if (this.run.status === 'won') this.collectStar(deltaMs / 1000);
    else this.star.setRotation(Math.sin(this.time * 1.5) * 0.15);
    return smashed.length;
  }

  /** The star jumps up, spins, and flies into the ball. */
  private collectStar(seconds: number): void {
    if (!this.star.visible) return;
    const at = this.run.level.star;
    if (this.takenFor === 0) this.sparks.explode(18, at.x * PPM, -at.y * PPM);
    this.takenFor += seconds;
    const t = Math.min(1, this.takenFor / STAR_TAKE_SECONDS);
    const pull = t * t * t;
    const ball = this.run.world.drawPosition;
    this.star
      .setPosition(mix(at.x, ball.x, pull) * PPM, -(mix(at.y, ball.y, pull) + Math.sin(t * Math.PI) * 1.1) * PPM)
      .setRotation(t * Math.PI * 4)
      .setDisplaySize(this.starSize * starScale(t), this.starSize * starScale(t));
    if (t < 1) return;
    this.star.setVisible(false);
    this.sparks.explode(40, ball.x * PPM, -ball.y * PPM);
    this.confetti.explode(reducedMotion() ? 0 : 70, ball.x * PPM, -ball.y * PPM);
  }

  /** Bobs the items still in the level, and lifts away the ones just collected. */
  private float(images: Phaser.GameObjects.Image[], at: Vec[], taken: Set<number>, reach: number, sparks: number): void {
    images.forEach((image, i) => {
      if (!image.active && !taken.has(i)) {
        // It was put back.
        this.scene.tweens.killTweensOf(image);
        image.setActive(true).setAlpha(1);
      }
      if (!image.active) return;
      image.y = -(at[i].y + Math.sin(this.time * 3 + i) * reach) * PPM;
      if (!taken.has(i)) return;
      image.setActive(false);
      this.sparks.explode(sparks, image.x, image.y);
      this.scene.tweens.add({ targets: image, y: image.y - 40, alpha: 0, duration: 350, ease: 'Quad.easeOut' });
    });
  }
}

function drawPowerup(c: Ctx, color: string, path: string, picture: HTMLImageElement): void {
  c.beginPath();
  c.arc(0, 0, 42, 0, Math.PI * 2);
  c.fillStyle = picture.complete ? '#f3f1e8' : color;
  c.fill();
  c.strokeStyle = picture.complete ? color : '#ffffff';
  c.lineWidth = 7;
  c.stroke();
  if (picture.complete) {
    c.drawImage(picture, -29, -29, 58, 58);
    return;
  }
  c.strokeStyle = '#ffffff';
  c.scale(2.2, 2.2);
  c.translate(-12, -12);
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke(new Path2D(path));
}

function paint(scene: Phaser.Scene, key: string, size: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, size, size)!;
  const c = texture.getContext();
  c.translate(size / 2, size / 2);
  draw(c);
  texture.refresh();
}

/** One room of a building: a wall with a timber frame and a window. */
function drawBlock(c: Ctx): void {
  c.fillStyle = '#e3b27c';
  c.fillRect(-40, -40, 80, 80);
  c.strokeStyle = '#7a4a28';
  c.lineWidth = 8;
  c.strokeRect(-36, -36, 72, 72);
  c.fillStyle = '#ffe9a3';
  c.fillRect(-17, -19, 34, 38);
  c.lineWidth = 4;
  c.strokeRect(-17, -19, 34, 38);
  c.beginPath();
  c.moveTo(0, -19);
  c.lineTo(0, 19);
  c.moveTo(-17, 0);
  c.lineTo(17, 0);
  c.stroke();
}

function drawCoin(c: Ctx): void {
  const g = c.createRadialGradient(-7, -8, 1, 0, 0, 23);
  g.addColorStop(0, '#fffbe0');
  g.addColorStop(0.4, '#ffd02e');
  g.addColorStop(1, '#b06f00');
  c.beginPath();
  c.arc(0, 0, 22, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = '#7d4d00';
  c.lineWidth = 2;
  c.stroke();
}

function drawSpark(c: Ctx): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 11 : 3.5;
    c.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  }
  c.closePath();
  c.fillStyle = '#ffe27a';
  c.fill();
}

function drawStar(c: Ctx): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 54 : 25;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  const g = c.createLinearGradient(0, -54, 0, 54);
  g.addColorStop(0, '#fff4a8');
  g.addColorStop(1, '#ffb400');
  c.lineJoin = 'round';
  c.strokeStyle = '#8a5200';
  c.lineWidth = 12;
  c.stroke();
  c.fillStyle = g;
  c.fill();
}
