import * as Phaser from 'phaser';
import { BALL_RADIUS, PIXELS_PER_METER as PPM, type Vec } from '../sim/constants';
import type { Surface } from '../sim/surface';
import type { PlaceStyle } from '../theme/places';

type Blade = { x: number; y: number; tall: number; lean: number; bend: number };
type Speck = { x: number; y: number; depth: number; phase: number };
type Chip = { x: number; y: number; vx: number; vy: number; life: number };

const BLADE_GAP = 0.16;
/** Blades grow on ground no steeper than this. */
const MAX_BLADE_SLOPE = 1.2;

const color = (hex: string) => parseInt(hex.slice(1), 16);
const wrap = (v: number, size: number) => ((v % size) + size) % size;

/** What the place does around the ball: bending grass, spray from the ground, and leaves, snow, dust or embers in the air. */
export class PlaceView {
  private readonly blades: Blade[] = [];
  private readonly chips: Chip[] = [];
  private readonly specks: Speck[];
  private readonly graphics: Phaser.GameObjects.Graphics;
  /** What floats in the air, behind the ground. */
  private readonly air: Phaser.GameObjects.Graphics;
  private time = 0;
  private drift = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    ground: Vec[],
    private readonly place: PlaceStyle,
    private readonly surface: Surface,
  ) {
    this.graphics = scene.add.graphics();
    this.air = scene.add.graphics().setDepth(-1);
    this.specks = Array.from({ length: place.weather.count }, () => ({
      x: Math.random(), y: Math.random(), depth: 0.5 + Math.random() * 0.5, phase: Math.random() * 7,
    }));
    if (place.id === 'grass') this.plant(ground);
  }

  update(deltaMs: number, ball: Vec, velocity: Vec, touching: boolean): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.time += dt;
    this.graphics.clear();
    this.air.clear();
    if (this.place.id === 'grass') this.drawGrass(dt, ball, velocity);
    if (this.place.spray) this.addSpray(ball, velocity, touching);
    this.drawChips(dt, color(this.place.spray ?? this.place.edge));
    this.drawSpecks(dt);
  }

  /** Dust or grass thrown to both sides by a hard landing. */
  land(ball: Vec, speed: number): void {
    if (speed < 4) return;
    const count = Math.min(16, Math.round(speed * 1.2));
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      this.chips.push({
        x: ball.x + side * BALL_RADIUS * 0.5, y: ball.y - BALL_RADIUS * 0.85,
        vx: side * (0.8 + Math.random() * speed * 0.3), vy: 0.6 + Math.random() * speed * 0.22, life: 0.35 + Math.random() * 0.25,
      });
    }
  }

  private plant(ground: Vec[]): void {
    for (let i = 1; i < ground.length; i++) {
      const a = ground[i - 1];
      const b = ground[i];
      const run = b.x - a.x;
      if (run <= 0 || Math.abs((b.y - a.y) / run) > MAX_BLADE_SLOPE) continue;
      for (let x = a.x; x < b.x; x += BLADE_GAP) {
        this.blades.push({
          x, y: a.y + ((b.y - a.y) * (x - a.x)) / run,
          tall: 0.2 + Math.random() * 0.22, lean: (Math.random() - 0.5) * 0.16, bend: 0,
        });
      }
    }
  }

  /** The ball presses blades over the way it is going. They spring back slowly behind it. */
  private drawGrass(dt: number, ball: Vec, velocity: Vec): void {
    const view = this.scene.cameras.main.worldView;
    this.graphics.lineStyle(3, color(this.place.edge));
    for (const blade of this.blades) {
      const off = blade.x - ball.x;
      const near = Math.abs(off) < BALL_RADIUS * 1.15 && ball.y - blade.y < BALL_RADIUS + blade.tall;
      if (near) {
        const way = Math.abs(velocity.x) > 0.3 ? Math.sign(velocity.x) : Math.sign(off) || 1;
        blade.bend += (way - blade.bend) * Math.min(1, dt * 25);
      } else {
        blade.bend *= Math.exp(-dt * 2.2);
      }
      if (blade.x * PPM < view.left - 20 || blade.x * PPM > view.right + 20) continue;
      const sway = Math.sin(this.time * 1.6 + blade.x) * 0.04;
      const over = blade.lean + sway + blade.bend * blade.tall;
      const height = blade.tall * (1 - Math.abs(blade.bend) * 0.75);
      this.graphics.lineBetween(blade.x * PPM, -blade.y * PPM, (blade.x + over) * PPM, -(blade.y + height) * PPM);
    }
  }

  private addSpray(ball: Vec, velocity: Vec, touching: boolean): void {
    const speed = Math.hypot(velocity.x, velocity.y);
    if (touching && speed > 2.5 && this.chips.length < 60) {
      this.chips.push({
        x: ball.x - Math.sign(velocity.x) * BALL_RADIUS * 0.5, y: ball.y - BALL_RADIUS * 0.85,
        vx: velocity.x * 0.25 + (Math.random() - 0.5) * 2, vy: 1 + Math.random() * speed * 0.3, life: 0.5,
      });
    }
  }

  private drawChips(dt: number, tint: number): void {
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const chip = this.chips[i];
      chip.life -= dt;
      chip.vy -= 12 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      if (chip.life <= 0) {
        this.chips.splice(i, 1);
        continue;
      }
      this.graphics.fillStyle(tint, Math.min(1, chip.life * 2));
      this.graphics.fillCircle(chip.x * PPM, -chip.y * PPM, 2.5);
    }
  }

  /** They fill the view, and move the way, and as fast as, the wind really blows. */
  private drawSpecks(dt: number): void {
    const view = this.scene.cameras.main.worldView;
    const { kind, color: hex } = this.place.weather;
    const tint = color(hex);
    this.drift += this.surface.wind * 2.2 * PPM * dt;
    for (const s of this.specks) {
      const fall = {
        none: 0, leaves: Math.sin(this.time * 1.7 + s.phase) * 18, snow: this.time * 45 * s.depth,
        embers: -this.time * 60 * s.depth, dust: Math.sin(this.time * 0.6 + s.phase) * 14,
      }[kind];
      const sway = kind === 'embers' || kind === 'dust' ? Math.sin(this.time * 0.9 + s.phase * 3) * 16 : 0;
      const x = view.left + wrap(s.x * view.width + this.drift * s.depth + sway - view.left * s.depth, view.width);
      const y = view.top + wrap(s.y * view.height + fall - view.top * s.depth, view.height);
      if (kind === 'leaves') {
        const turn = this.time * 5 * s.depth + s.phase;
        const reach = 6 * s.depth;
        this.air.lineStyle(3.5 * s.depth, tint);
        this.air.lineBetween(x - Math.cos(turn) * reach, y - Math.sin(turn) * reach, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach);
        continue;
      }
      // Embers flicker, and dust comes and goes in the light.
      const lit = kind === 'snow' ? 0.4 + s.depth * 0.4 : 0.35 + 0.35 * Math.sin(this.time * (kind === 'embers' ? 7 : 1.3) + s.phase * 5);
      if (kind === 'embers') {
        this.air.fillStyle(tint, lit * 0.3);
        this.air.fillCircle(x, y, 3 + s.depth * 3);
      }
      this.air.fillStyle(tint, lit);
      this.air.fillCircle(x, y, 1 + s.depth * 1.6);
    }
  }
}
