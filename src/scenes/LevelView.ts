import * as Phaser from 'phaser';
import { PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';
import { POWERUP_RADIUS } from '../sim/powerups';
import { POWERUPS } from '../theme/icons';
import { COIN_RADIUS, STAR_RADIUS, type LevelRun } from '../sim/levelRun';

type Ctx = CanvasRenderingContext2D;

/** Draws what a level adds to the land: buildings, coins, the star and flying debris. */
export class LevelView {
  private readonly blocks: Phaser.GameObjects.Image[] = [];
  private readonly coins: Phaser.GameObjects.Image[];
  private readonly powerups: Phaser.GameObjects.Image[];
  private readonly star: Phaser.GameObjects.Image;
  private readonly debris: Phaser.GameObjects.Particles.ParticleEmitter;
  private time = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly run: LevelRun) {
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
      paint(scene, `powerup-${spot.id}`, 96, (c) => drawPowerup(c, color, path));
      const size = POWERUP_RADIUS * 2.3 * PPM;
      return scene.add.image(spot.x * PPM, -spot.y * PPM, `powerup-${spot.id}`).setDisplaySize(size, size);
    });
    const starSize = STAR_RADIUS * 2.3 * PPM;
    this.star = scene.add.image(run.level.star.x * PPM, -run.level.star.y * PPM, 'star').setDisplaySize(starSize, starSize);
    this.debris = scene.add.particles(0, 0, 'chip', {
      speed: { min: 60, max: 300 }, gravityY: 700, lifespan: 800,
      rotate: { start: 0, end: 540 }, scale: { start: 1, end: 0.4 }, emitting: false,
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

    this.float(this.coins, level.coins, taken, 0.05);
    this.float(this.powerups, level.powerups, takenPowerups, 0.12);
    this.star.setRotation(Math.sin(this.time * 1.5) * 0.15);
    return smashed.length;
  }

  /** Bobs the items still in the level, and lifts away the ones just collected. */
  private float(images: Phaser.GameObjects.Image[], at: Vec[], taken: Set<number>, reach: number): void {
    images.forEach((image, i) => {
      if (!image.active) return;
      image.y = -(at[i].y + Math.sin(this.time * 3 + i) * reach) * PPM;
      if (!taken.has(i)) return;
      image.setActive(false);
      this.scene.tweens.add({ targets: image, y: image.y - 40, alpha: 0, duration: 350, ease: 'Quad.easeOut' });
    });
  }
}

function drawPowerup(c: Ctx, color: string, path: string): void {
  c.beginPath();
  c.arc(0, 0, 42, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = 7;
  c.stroke();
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
