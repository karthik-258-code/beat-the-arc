import * as Phaser from 'phaser';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';
import type { PowerupId } from '../sim/powerups';
import { POWERUPS } from '../theme/icons';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type Echo = { image: Phaser.GameObjects.Image; life: number };

const R = BALL_RADIUS * PPM;
const FIRE = [0xfff3b0, 0xffc02e, 0xff6a1a, 0xc2261d];
const LEAF = [0xeafff0, 0x7dffb4, 0x22c777];
const SKY = [0xffffff, 0x9fd4ff, 0x3f9bff];
const TIME = [0xf3e8ff, 0xb98cff, 0x7a3ff0];
const SPEED = [0xffffff, 0xffd08a, 0xff8a1f];
const PALETTE: Record<PowerupId, number[]> = { powerball: FIRE, superBounce: LEAF, double: SKY, rewind: TIME, superSpeed: SPEED };

const FIRE_SECONDS = 1.1;
const RUSH_SECONDS = 0.9;
const ECHO_GAP = 0.045;
const ECHO_LIFE = 0.32;
/** Pictures of the ball left between the two ends of a rewind. */
const REWIND_ECHOES = 9;

const color = (hex: string) => parseInt(hex.slice(1), 16);

export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * What a ball looks like while its powers work: fire for Powerball, a green spring for Super bounce,
 * streaks for Super speed, a puff of air for Double jump and a trail of copies for Rewind.
 */
export class PowerFx {
  /** Behind the ball. */
  private readonly glow: Phaser.GameObjects.Image;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly bits: Record<PowerupId, Emitter>;
  private readonly echoes: Echo[] = [];
  private readonly calm = reducedMotion();
  private time = 0;
  private burning = 0;
  private rushing = 0;
  private sinceEcho = 0;
  private wasPowered = false;
  private wasBouncy = false;
  private combo = 0;

  /** `skin` is the texture of this ball, for the copies it leaves behind. */
  constructor(private readonly scene: Phaser.Scene, private readonly skin: string, private readonly shake: (strength: number) => void = () => {}) {
    paintGlow(scene);
    this.glow = scene.add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false).setDepth(-0.5);
    this.lines = scene.add.graphics().setDepth(1);
    const bits = (id: PowerupId) => scene.add.particles(0, 0, 'fx-glow', {
      tint: PALETTE[id], blendMode: 'ADD', emitting: false, speed: { min: 40, max: 260 },
      scale: { start: id === 'powerball' ? 0.6 : 0.42, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: { min: 260, max: 620 },
      gravityY: id === 'powerball' ? -160 : 120,
    }).setDepth(id === 'powerball' ? -0.3 : 1);
    this.bits = { powerball: bits('powerball'), superBounce: bits('superBounce'), double: bits('double'), rewind: bits('rewind'), superSpeed: bits('superSpeed') };
  }

  /** The moment a power is used. `from` is where the ball was, which matters for a rewind. */
  use(id: PowerupId, at: Vec, from: Vec = at): void {
    const { x, y } = pixels(at);
    this.ring(x, y, color(POWERUPS[id].color), 2.6);
    this.bits[id].explode(this.calm ? 8 : 26, x, y);
    if (id === 'superSpeed') {
      this.rushing = RUSH_SECONDS;
      this.ring(x, y, 0xffd08a, 4.2, 0.4);
      this.shake(0.004);
    } else if (id === 'double') {
      // Flat rings of air pushed away under the ball.
      this.ring(x, y + R, 0x9fd4ff, 3.4, 0.3);
      this.ring(x, y + R * 1.8, 0xffffff, 2.2, 0.3);
    } else if (id === 'rewind') {
      const start = pixels(from);
      this.ring(start.x, start.y, 0xb98cff, 2.2);
      this.bits.rewind.explode(this.calm ? 6 : 16, start.x, start.y);
      for (let i = 0; i < REWIND_ECHOES; i++) {
        const t = i / REWIND_ECHOES;
        // The copies follow the arc back, and those nearest the end stay longest.
        const lift = Math.sin(t * Math.PI) * Math.min(90, Math.abs(start.x - x) * 0.35);
        this.echo(start.x + (x - start.x) * t, start.y + (y - start.y) * t - lift, 0xb98cff, 0.35 + t * 0.5);
      }
    }
  }

  /** From two perfect jumps in a row, the ball glows more with each one. */
  setCombo(row: number): void {
    this.combo = row > 1 ? Math.min(6, row) : 0;
  }

  /** The moment a perfect jump leaves the ground. */
  perfect(at: Vec, row: number): void {
    const { x, y } = pixels(at);
    this.ring(x, y, 0xffe27a, 2.2 + Math.min(6, row) * 0.5);
    if (row > 1) this.ring(x, y + R, 0xffffff, 3 + Math.min(6, row) * 0.5, 0.35);
    this.bits.superSpeed.explode((this.calm ? 4 : 10) + Math.min(6, row) * 4, x, y);
  }

  /** Called every frame with how the ball stands. */
  update(deltaMs: number, at: Vec, velocity: Vec, powered: boolean, bouncy: boolean, visible = true): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.time += dt;
    const { x, y } = pixels(at);
    this.lines.clear();
    this.fadeEchoes(dt);
    if (!visible) {
      this.glow.setVisible(false);
      this.burning = this.rushing = 0;
      return;
    }
    const speed = Math.hypot(velocity.x, velocity.y);
    // Powerball is spent by jumping, and Super bounce by landing.
    if (this.wasPowered && !powered && speed > 3) this.blastOff(x, y);
    if (this.wasBouncy && !bouncy && speed > 1) this.spring(x, y);
    this.wasPowered = powered;
    this.wasBouncy = bouncy;
    this.burning = Math.max(0, this.burning - dt);
    this.rushing = Math.max(0, this.rushing - dt);

    if (powered || this.burning > 0) this.flames(x, y, velocity, powered);
    if (bouncy) this.coil(x, y);
    if (this.rushing > 0) this.streaks(x, y, velocity, speed);
    const lit = powered || this.burning > 0 ? 0xff7a22 : bouncy ? 0x37e08a : this.rushing > 0 ? 0xffa646 : this.combo ? 0xffd23f : null;
    this.glow.setVisible(lit !== null);
    if (lit !== null) {
      const pulse = this.calm ? 1 : 1 + Math.sin(this.time * 11) * 0.12;
      const size = R * (6.5 + this.combo * 0.6) * pulse;
      this.glow.setPosition(x, y).setTint(lit).setAlpha(0.8).setDisplaySize(size, size);
    }
    if (this.burning > 0 || this.rushing > 0) this.leaveEchoes(dt, x, y);
  }

  private blastOff(x: number, y: number): void {
    this.burning = FIRE_SECONDS;
    this.ring(x, y + R, 0xffc02e, 4, 0.35);
    this.ring(x, y, 0xff6a1a, 3);
    this.bits.powerball.explode(this.calm ? 10 : 38, x, y + R * 0.6);
    this.shake(0.006);
  }

  private spring(x: number, y: number): void {
    this.ring(x, y + R, 0x7dffb4, 5, 0.28);
    this.ring(x, y + R, 0xeafff0, 3.2, 0.28);
    this.bits.superBounce.explode(this.calm ? 10 : 36, x, y + R);
    this.shake(0.006);
  }

  /** Fire licks up around a waiting ball, and streams behind a flying one. */
  private flames(x: number, y: number, v: Vec, waiting: boolean): void {
    const count = this.calm ? 0 : waiting ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const back = waiting ? 0 : 0.012 * i * PPM;
      this.bits.powerball.emitParticleAt(x + Math.cos(a) * R * 0.8 - v.x * back, y + Math.sin(a) * R * 0.8 + v.y * back, 1);
    }
  }

  /** Two turns of a glowing spring under the ball, squeezing and stretching. */
  private coil(x: number, y: number): void {
    const stretch = this.calm ? 1 : 1 + Math.sin(this.time * 9) * 0.22;
    [0.55, 0.95, 1.35].forEach((down, i) => {
      this.lines.lineStyle(3, i % 2 ? 0xeafff0 : 0x37e08a, 0.95 - i * 0.2);
      this.lines.strokeEllipse(x, y + R * (0.35 + down * stretch * 0.6), R * (2.5 - i * 0.4), R * 0.62);
    });
  }

  private streaks(x: number, y: number, v: Vec, speed: number): void {
    if (speed < 1) return;
    const [dx, dy] = [v.x / speed, -v.y / speed];
    const left = this.rushing / RUSH_SECONDS;
    for (let i = -3; i <= 3; i++) {
      const wobble = this.calm ? 1 : 0.7 + 0.3 * Math.sin(this.time * 40 + i * 9);
      const long = (3.6 - Math.abs(i) * 0.6) * R * 1.5 * left * wobble;
      const [sx, sy] = [x - dx * R * 0.9 - dy * i * R * 0.34, y - dy * R * 0.9 + dx * i * R * 0.34];
      this.lines.lineStyle(i % 2 ? 2 : 3.5, i % 2 ? 0xffffff : 0xffa646, 0.85 * left);
      this.lines.lineBetween(sx, sy, sx - dx * long, sy - dy * long);
    }
  }

  private leaveEchoes(dt: number, x: number, y: number): void {
    this.sinceEcho += dt;
    if (this.calm || this.sinceEcho < ECHO_GAP) return;
    this.sinceEcho = 0;
    this.echo(x, y, this.burning > 0 ? 0xff8a34 : 0xffc98a, ECHO_LIFE);
  }

  private echo(x: number, y: number, tint: number, life: number): void {
    const image = this.scene.add.image(x, y, this.skin).setDisplaySize(R * 2, R * 2).setTint(tint).setDepth(-0.4);
    this.echoes.push({ image, life });
  }

  private fadeEchoes(dt: number): void {
    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const echo = this.echoes[i];
      echo.life -= dt;
      if (echo.life <= 0) {
        echo.image.destroy();
        this.echoes.splice(i, 1);
      } else {
        echo.image.setAlpha(Math.min(0.55, echo.life * 1.6));
      }
    }
  }

  /** A ring that opens and fades. `flat` below 1 lays it on the ground. */
  private ring(x: number, y: number, tint: number, size: number, flat = 1): void {
    const ring = this.scene.add.ellipse(x, y, R * 2, R * 2 * flat).setStrokeStyle(5, tint, 1).setDepth(1);
    this.scene.tweens.add({
      targets: ring, scale: this.calm ? 1.4 : size, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy(),
    });
  }
}

const pixels = (p: Vec) => ({ x: p.x * PPM, y: -p.y * PPM });

export function paintGlow(scene: Phaser.Scene): void {
  if (scene.textures.exists('fx-glow')) return;
  const size = 64;
  const texture = scene.textures.createCanvas('fx-glow', size, size)!;
  const c = texture.getContext();
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  texture.refresh();
}
