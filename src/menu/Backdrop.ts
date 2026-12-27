import type { BallStyle } from '../theme/balls';
import { drawBall } from '../theme/drawBall';
import { PLACES, type PlaceId, type PlaceStyle } from '../theme/places';

type Flake = { x: number; y: number; depth: number; phase: number };

/** Hill outlines, 0 to 1, for each place: x is in screen heights. */
const RIDGES: Record<PlaceId, (x: number) => number> = {
  grass: (x) => 0.5 + 0.28 * Math.sin(x * 2.1) + 0.16 * Math.sin(x * 4.7 + 1),
  // Flat-topped mesas.
  canyon: (x) => Math.min(0.85, Math.max(0.22, 0.5 + 0.9 * Math.sin(x * 3.1) + 0.3 * Math.sin(x * 7.3))),
  // Sharp peaks.
  ice: (x) => 0.1 + 0.68 * tri(x * 0.9) + 0.18 * tri(x * 2.3 + 0.4),
};

function tri(x: number): number {
  return 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1);
}

/** The living scene behind the start page: the chosen place, with the chosen ball standing in it. */
export class Backdrop {
  private readonly c: CanvasRenderingContext2D;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly flakes: Flake[] = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), depth: 0.4 + Math.random() * 0.6, phase: Math.random() * 7,
  }));
  private readonly paintings = new Map<PlaceId, HTMLImageElement>();
  private width = 0;
  private height = 0;
  private ground = 0;
  private frame = 0;
  private last = 0;
  private fromPlace: PlaceStyle;
  private placeSince = -1e9;
  private oldBall: BallStyle | null = null;
  private ballSince = -1e9;
  private hop = 0;
  private hopSpeed = 0;
  private turn = 0;
  private spin = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private place: PlaceStyle,
    private ball: BallStyle,
  ) {
    this.c = canvas.getContext('2d')!;
    this.fromPlace = place;
    for (const { id, art } of PLACES) {
      const image = new Image();
      image.src = art;
      this.paintings.set(id, image);
    }
  }

  start(): void {
    cancelAnimationFrame(this.frame);
    const tick = (now: number) => {
      this.draw(now);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  /** groundY: where the ball stands, in CSS pixels from the top. */
  layout(width: number, height: number, groundY: number): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.ground = groundY;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setPlace(place: PlaceStyle): void {
    if (place === this.place) return;
    this.fromPlace = this.place;
    this.place = place;
    this.placeSince = performance.now();
  }

  setBall(ball: BallStyle): void {
    if (ball === this.ball) return;
    this.oldBall = this.ball;
    this.ball = ball;
    this.ballSince = performance.now();
  }

  bounce(): void {
    if (this.hop === 0) {
      this.hopSpeed = 7.5;
      this.spin = 5;
    }
  }

  get ballBox(): { x: number; y: number; r: number } {
    const r = Math.max(34, Math.min(this.ground * 0.23, this.width * 0.17, 120));
    return { x: this.width / 2, y: this.ground - r, r };
  }

  private draw(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const c = this.c;
    const fade = this.still.matches ? 1 : Math.min(1, (now - this.placeSince) / 450);
    if (fade < 1) this.drawPlace(this.fromPlace, now);
    c.globalAlpha = fade;
    this.drawPlace(this.place, now);
    c.globalAlpha = 1;
    this.drawBalls(now, dt);
    if (!this.still.matches) this.drawWeather(now / 1000);
  }

  private drawPlace(place: PlaceStyle, now: number): void {
    const { c, width, height, ground } = this;
    const painting = this.paintings.get(place.id)!;
    if (painting.complete && painting.naturalWidth > 0) {
      // The lowest part of the painting hides behind the ground.
      const scale = Math.max(width / painting.naturalWidth, ground / (painting.naturalHeight * 0.88));
      const w = painting.naturalWidth * scale;
      const h = painting.naturalHeight * scale;
      c.drawImage(painting, (width - w) / 2, ground - h * 0.88, w, h);
    } else {
      this.drawHills(place);
    }

    c.fillStyle = place.ground;
    c.fillRect(0, ground, width, height - ground);
    c.fillStyle = place.edge;
    c.fillRect(0, ground, width, 9);
    if (place.id === 'grass') this.drawGrass(place.edge, now / 1000);
  }

  private drawHills(place: PlaceStyle): void {
    const { c, width, height, ground } = this;
    const sky = c.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, place.skyTop);
    sky.addColorStop(1, place.skyLow);
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);

    place.hills.forEach((color, i) => {
      const rise = ground * (i === 0 ? 0.62 : 0.36);
      const ridge = (x: number) =>
        ground - 6 - rise * RIDGES[place.id](((x - width / 2) / ground) * (1 + i * 0.5) + 5.3 + i * 2.7);
      c.beginPath();
      c.moveTo(0, height);
      for (let x = 0; x <= width + 4; x += 4) c.lineTo(x, ridge(x));
      c.lineTo(width, height);
      c.fillStyle = color;
      c.fill();
    });
  }

  private drawGrass(color: string, t: number): void {
    const { c, ground } = this;
    const ball = this.ballBox;
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i * 9 < this.width + 9; i++) {
      const x = i * 9;
      const tall = 9 + ((i * 7919) % 11);
      const off = x - ball.x;
      // Blades beside the ball lean away from it.
      const push = Math.abs(off) < ball.r && this.hop < 5 ? Math.sign(off || 1) * 9 : 0;
      const sway = this.still.matches ? 0 : Math.sin(t * 1.6 + x * 0.02) * 2.5;
      c.moveTo(x, ground + 2);
      c.quadraticCurveTo(x, ground - tall * 0.6, x + sway + push, ground - tall + Math.abs(push) * 0.6);
    }
    c.stroke();
  }

  private drawBalls(now: number, dt: number): void {
    const { x, y, r } = this.ballBox;
    const t = this.still.matches ? 1 : Math.min(1, (now - this.ballSince) / 700);
    const ease = 1 - (1 - t) ** 3;
    // On ice the ball slides more than it turns.
    const grip = this.place.id === 'ice' ? 0.25 : 1;
    const away = this.width / 2 + r * 2;

    if (this.hop > 0 || this.hopSpeed > 0) {
      this.hop += this.hopSpeed * r * dt;
      this.hopSpeed -= 22 * dt;
      if (this.hop <= 0) {
        this.hop = 0;
        this.hopSpeed = this.hopSpeed < -2.2 ? -this.hopSpeed * 0.6 : 0;
      }
    }
    this.turn += this.spin * dt;
    this.spin *= Math.exp(-dt * (this.hop > 0 ? 0.4 : 3 * grip));

    if (this.oldBall && t < 1) this.drawOne(this.oldBall, x + away * ease, y, r, (away * ease * grip) / r);
    const offset = -away * (1 - ease);
    this.drawOne(this.ball, x + offset, y - this.hop, r, this.turn + (offset * grip) / r);
  }

  private drawOne(ball: BallStyle, x: number, y: number, r: number, turn: number): void {
    const { c, ground } = this;
    const lift = Math.max(0, ground - r - y) / r;
    c.save();
    c.translate(x, ground + 4);
    c.scale(1 + lift * 0.15, 0.16);
    c.beginPath();
    c.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    c.fillStyle = `rgba(10,15,30,${0.4 / (1 + lift)})`;
    c.fill();
    c.restore();
    c.save();
    c.translate(x, y + 3);
    drawBall(c, r, ball, turn);
    c.restore();
  }

  private drawWeather(t: number): void {
    const { c, width, height, place } = this;
    const count = place.id === 'ice' ? 70 : place.id === 'canyon' ? 34 : 14;
    for (const f of this.flakes.slice(0, count)) {
      const wrap = (v: number, size: number) => (((v % size) + size) % size) - 20;
      if (place.id === 'ice') {
        const px = wrap(f.x * width + Math.sin(t + f.phase) * 22, width + 40);
        const py = wrap(f.y * height + t * 55 * f.depth, height + 40);
        c.beginPath();
        c.arc(px, py, 1.2 + f.depth * 2.6, 0, Math.PI * 2);
        c.fillStyle = `rgba(255,255,255,${0.45 + f.depth * 0.5})`;
        c.fill();
      } else {
        const windy = place.id === 'canyon';
        const px = wrap(f.x * width + t * (windy ? 330 : 22) * f.depth, width + 40);
        const py = wrap(f.y * this.ground + Math.sin(t * 1.7 + f.phase) * 26, this.ground);
        c.save();
        c.translate(px, py);
        c.rotate(windy ? t * 5 * f.depth + f.phase : Math.sin(t + f.phase));
        c.beginPath();
        c.ellipse(0, 0, windy ? 7 * f.depth : 3, windy ? 3 * f.depth : 2, 0, 0, Math.PI * 2);
        c.fillStyle = windy ? '#8c3d1f' : 'rgba(255,255,255,.8)';
        c.fill();
        c.restore();
      }
    }
  }
}
