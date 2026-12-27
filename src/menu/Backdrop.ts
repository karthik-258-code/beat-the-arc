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
    const { c, width, height, place } = this;
    const count = place.id === 'ice' ? 70 : place.id === 'canyon' ? 34 : 14;
    const wrap = (v: number, size: number) => (((v % size) + size) % size) - 20;
    for (const f of this.flakes.slice(0, count)) {
      if (place.id === 'ice') {
        c.beginPath();
        c.arc(wrap(f.x * width + Math.sin(t + f.phase) * 22, width + 40), wrap(f.y * height + t * 55 * f.depth, height + 40), 1.2 + f.depth * 2.6, 0, Math.PI * 2);
        c.fillStyle = `rgba(255,255,255,${0.45 + f.depth * 0.5})`;
        c.fill();
        continue;
      }
      const windy = place.id === 'canyon';
      c.save();
      c.translate(wrap(f.x * width + t * (windy ? 330 : 22) * f.depth, width + 40), wrap(f.y * height + Math.sin(t * 1.7 + f.phase) * 26, height));
      c.rotate(windy ? t * 5 * f.depth + f.phase : Math.sin(t + f.phase));
      c.beginPath();
      c.ellipse(0, 0, windy ? 7 * f.depth : 3, windy ? 3 * f.depth : 2, 0, 0, Math.PI * 2);
      c.fillStyle = windy ? '#8c3d1f' : 'rgba(255,255,255,.8)';
      c.fill();
      c.restore();
    }
  }
}
