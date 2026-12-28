import { PLACES, type PlaceId, type PlaceStyle } from '../theme/places';

type Flake = { x: number; y: number; depth: number; phase: number };

/** The painted stage behind the start page, a little dark so the cards stand out, with its own weather. */
export class Backdrop {
  private readonly c: CanvasRenderingContext2D;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly flakes: Flake[] = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), depth: 0.4 + Math.random() * 0.6, phase: Math.random() * 7,
  }));
  private readonly paintings = new Map<PlaceId, HTMLImageElement>();
  private width = 0;
  private height = 0;
  private frame = 0;
  private fromPlace: PlaceStyle;
  private placeSince = -1e9;

  constructor(private readonly canvas: HTMLCanvasElement, private place: PlaceStyle) {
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

  layout(width: number, height: number): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.width = width;
    this.height = height;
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

  private draw(now: number): void {
    const { c, width, height } = this;
    const fade = this.still.matches ? 1 : Math.min(1, (now - this.placeSince) / 450);
    if (fade < 1) this.drawPlace(this.fromPlace);
    c.globalAlpha = fade;
    this.drawPlace(this.place);
    c.globalAlpha = 1;
    if (!this.still.matches) this.drawWeather(now / 1000);
    const shade = c.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, 'rgba(10,14,20,.5)');
    shade.addColorStop(0.35, 'rgba(10,14,20,.28)');
    shade.addColorStop(1, 'rgba(10,14,20,.62)');
    c.fillStyle = shade;
    c.fillRect(0, 0, width, height);
  }

  private drawPlace(place: PlaceStyle): void {
    const { c, width, height } = this;
    const painting = this.paintings.get(place.id)!;
    c.fillStyle = place.skyLow;
    c.fillRect(0, 0, width, height);
    if (!painting.complete || !painting.naturalWidth) return;
    const scale = Math.max(width / painting.naturalWidth, height / painting.naturalHeight);
    const w = painting.naturalWidth * scale;
    const h = painting.naturalHeight * scale;
    c.drawImage(painting, (width - w) / 2, (height - h) / 2, w, h);
  }

  private drawWeather(t: number): void {
    const { c, width, height } = this;
    const { kind, color, count } = this.place.weather;
    const wrap = (v: number, size: number) => (((v % size) + size) % size) - 20;
    // Grass hills have nothing in the air while playing, but a few seeds drift here.
    for (const f of this.flakes.slice(0, kind === 'none' ? 14 : count)) {
      const sway = Math.sin(t * 1.7 + f.phase) * 26;
      const windy = kind === 'leaves';
      const across = windy ? t * 330 * f.depth : kind === 'snow' || kind === 'embers' ? Math.sin(t + f.phase) * 22 : t * 22 * f.depth;
      const down = kind === 'snow' ? t * 55 * f.depth : kind === 'embers' ? -t * 75 * f.depth : sway;
      c.save();
      c.translate(wrap(f.x * width + across, width + 40), wrap(f.y * height + down, height + 40));
      c.beginPath();
      if (windy) {
        c.rotate(t * 5 * f.depth + f.phase);
        c.ellipse(0, 0, 7 * f.depth, 3 * f.depth, 0, 0, Math.PI * 2);
      } else {
        c.arc(0, 0, 1.2 + f.depth * 2.4, 0, Math.PI * 2);
        c.globalAlpha = kind === 'snow' || kind === 'none' ? 0.45 + f.depth * 0.45 : 0.5 + 0.4 * Math.sin(t * (kind === 'embers' ? 6 : 1.3) + f.phase * 5);
      }
      c.fillStyle = color;
      c.fill();
      c.restore();
    }
  }
}
