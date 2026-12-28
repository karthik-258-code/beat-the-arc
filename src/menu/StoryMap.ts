import { STAR_FOR, type Progress } from '../sim/progress';
import { icon } from '../theme/icons';
import { flagPic, lockPic, starPic } from '../theme/pictures';
import type { PlaceId } from '../theme/places';
import { MAP_LAND, thingSvg } from '../theme/scenery';

/** The three parts of the story, and the first level of each, counting from 0. */
const PARTS = [
  { name: 'First bounces', from: 0 },
  { name: 'The long road', from: 3 },
  { name: 'To the summit', from: 7 },
];
/** Pixels up the map from one level to the next, and more where a gate stands between. */
const CLIMB = 122;
const GATE_ROOM = 100;
/** Room above the last level, where the painted stage shows, and below the first. */
const SKY = 300;
const FOOT = 190;
/** How far the path swings from side to side, and how fast. */
const WIDEST_SWING = 290;
const SWING = 1.15;
const HOP_MS = 420;

type Point = { x: number; y: number };

/** Three stars, filled from the left. */
export const starsHtml = (count: number) =>
  `<span class="stars" role="img" aria-label="${count} of 3 stars">${STAR_FOR.map((_, i) => `<i${i < count ? ' data-on' : ''}>${starPic()}</i>`).join('')}</span>`;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
/** The same number from 0 to 1 every time, so the scenery stays where it is. */
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** The story as a path that winds up through the chosen stage, with a button for each level. */
export class StoryMap {
  readonly dialog = document.createElement('dialog');
  private readonly trail: HTMLElement;
  private readonly land: HTMLElement;
  private readonly home: HTMLElement;
  /** Where the ball stood when the map was last seen, so it can walk on from there. */
  private seen: number | null = null;

  constructor(
    private readonly levels: number, private readonly progress: Progress,
    private readonly ball: () => HTMLElement, private readonly place: () => PlaceId, onPick: (level: number) => void,
  ) {
    this.dialog.className = 'story-map';
    this.dialog.setAttribute('aria-labelledby', 'map-title');
    this.dialog.innerHTML = `
      <header><button type="button" class="back">${icon('M15 4 7 12l8 8', 26)}Back</button><h2 id="map-title">Story</h2><span class="map-total"></span></header>
      <div class="trail"><div class="land"></div></div>
      <button type="button" class="back to-ball" hidden>Go to my level</button>`;
    this.trail = this.dialog.querySelector('.trail')!;
    this.land = this.dialog.querySelector('.land')!;
    this.home = this.dialog.querySelector('.to-ball')!;
    this.dialog.querySelector('header .back')!.addEventListener('click', () => this.dialog.close());
    this.home.addEventListener('click', () => this.showBall('smooth'));
    this.land.addEventListener('click', (event) => {
      const stop = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-stop]');
      if (stop) onPick(Number(stop.dataset.stop));
    });
    this.trail.addEventListener('scroll', () => this.offerHome(), { passive: true });
    new ResizeObserver(() => this.draw()).observe(this.trail);
  }

  open(): void {
    if (!this.dialog.open) this.dialog.showModal();
    this.draw();
    this.showBall('instant');
    this.stop(this.progress.farthest).focus({ preventScroll: true });
    this.walk();
  }

  private stop(level: number): HTMLElement {
    return this.land.querySelector<HTMLElement>(`[data-stop="${level}"]`)!;
  }

  private showBall(behavior: ScrollBehavior): void {
    this.stop(this.progress.farthest).scrollIntoView({ block: 'center', behavior });
  }

  /** The way back shows up when the player's level is out of sight. */
  private offerHome(): void {
    const stop = this.land.querySelector(`[data-stop="${this.progress.farthest}"]`)?.getBoundingClientRect();
    const view = this.trail.getBoundingClientRect();
    this.home.hidden = !stop || (stop.bottom > view.top && stop.top < view.bottom);
  }

  /** Where the path is at `t`, which is 0 at the first level, 1 at the second and so on. */
  private at(t: number): Point {
    const { clientWidth: w } = this.trail;
    const swing = Math.min(WIDEST_SWING, w / 2 - 74);
    const gates = PARTS.slice(1).reduce((sum, { from }) => sum + clamp(t - from + 1, 0, 1) * GATE_ROOM, 0);
    return { x: w / 2 + swing * Math.sin(t * SWING - 0.7), y: this.height - FOOT - t * CLIMB - gates };
  }

  private get height(): number {
    return Math.max(this.trail.clientHeight, SKY + FOOT + (this.levels - 1) * CLIMB + (PARTS.length - 1) * GATE_ROOM);
  }

  private line(from: number, to: number): string {
    const steps = Math.max(1, Math.round((to - from) * 16));
    return Array.from({ length: steps + 1 }, (_, i) => {
      const { x, y } = this.at(from + ((to - from) * i) / steps);
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join('');
  }

  private draw(): void {
    const { clientWidth: w, clientHeight: h } = this.trail;
    if (!this.dialog.open || !w || !h) return;
    const { levels, progress, height } = this;
    const here = progress.farthest;
    const { parts, things } = MAP_LAND[this.place()];
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.stop;

    // Each part of the land ends in a wavy ridge, in front of the part above it.
    const ridge = (y: number, i: number) => {
      const wave = Array.from({ length: 25 }, (_, k) => `L${((k * w) / 24).toFixed(1)} ${(y + Math.sin(k * 0.62 + i * 2) * 15 + Math.sin(k * 1.7 + i) * 5).toFixed(1)}`).join('');
      return `M-20 ${height + 20}L-20 ${y}${wave}L${w + 20} ${y}L${w + 20} ${height + 20}Z`;
    };
    const tops = PARTS.map((_, i) => (i + 1 < PARTS.length ? this.at(PARTS[i + 1].from - 0.5).y - 34 : SKY - 105));
    const bands = tops.map((y, i) => `<path class="ridge" d="${ridge(y, i)}" fill="${parts[i]}"/>`).reverse().join('');
    const patches = Array.from({ length: Math.round((height * w) / 42000) }, (_, i) =>
      `<ellipse cx="${(chance(i) * w).toFixed()}" cy="${(SKY + chance(i + 0.3) * (height - SKY)).toFixed()}" rx="${(30 + chance(i + 0.6) * 60).toFixed()}" ry="${(9 + chance(i + 0.6) * 13).toFixed()}" fill="${i % 2 ? '#fff' : '#000'}" opacity="${i % 2 ? 0.16 : 0.07}"/>`).join('');

    this.land.style.cssText = `width:${w}px;height:${height}px`;
    this.land.innerHTML = `<div class="far"></div>
      <svg class="map-land" width="${w}" height="${height}" aria-hidden="true">${bands}${patches}
        <path class="road-side" d="${this.line(-1.7, levels - 1)}"/><path class="road-ahead" d="${this.line(-1.7, levels - 1)}"/>
        <path class="road-dots" d="${this.line(here, levels - 1)}"/>
        <path class="road-done" d="${this.line(-1.7, here)}"/><path class="road-stripes" d="${this.line(-1.7, here)}"/></svg>
      ${this.scenery(things, w, height)}
      ${PARTS.map((part, i) => this.gate(part, i, w)).join('')}
      ${Array.from({ length: levels }, (_, i) => {
        const { x, y } = this.at(i);
        const open = progress.isOpen(i);
        const state = i === here ? ' data-here' : progress.stars(i) === 3 ? ' data-full' : '';
        return `<div class="stop" style="left:${x.toFixed()}px;top:${y.toFixed()}px"${open ? ' data-open' : ''}${state}>
          ${i === levels - 1 ? `<span class="finish">${flagPic()}</span>` : ''}
          <button type="button" data-stop="${i}" ${open ? '' : 'disabled'} aria-label="Level ${i + 1}, ${open ? `${progress.stars(i)} of 3 stars` : `locked. Win a star on level ${i} first`}">${i + 1}${open ? '' : `<i class="lock">${lockPic()}</i>`}</button>
          ${open ? starsHtml(progress.stars(i)) : ''}</div>`;
      }).join('')}`;
    // The chosen ball waits at the farthest level.
    this.land.querySelector('.stop[data-here]')!.prepend(this.ball());
    this.dialog.querySelector('.map-total')!.innerHTML = `${starPic()}<b>${progress.total} of ${levels * 3}</b>`;
    if (focused) this.stop(Number(focused))?.focus({ preventScroll: true });
    this.offerHome();
  }

  /** Trees, rocks and so on, wherever the path leaves room for them. */
  private scenery(things: string[], w: number, height: number): string {
    const path = Array.from({ length: (this.levels + 2) * 8 }, (_, i) => this.at(i / 8 - 1.7));
    const found: { x: number; y: number; size: number; html: string }[] = [];
    const gates = PARTS.map(({ from }) => this.at(from - 0.5));
    for (let i = 0; i < 260 && found.length < (height * w) / 21000; i++) {
      const size = 62 + chance(i + 0.8) * 52;
      const x = chance(i + 0.1) * w;
      const y = SKY - 30 + chance(i + 0.4) * (height - SKY + 20);
      const free = path.every((p) => Math.hypot(p.x - x, (p.y - (y - size * 0.4)) * 0.9) > size * 0.45 + 62)
        && gates.every((g) => Math.abs(g.y - y + size * 0.4) > 40 + size * 0.5 || Math.abs(clamp(g.x, 118, w - 118) - x) > 125 + size * 0.5)
        && found.every((other) => Math.hypot(other.x - x, other.y - y) > (other.size + size) * 0.52);
      if (!free) continue;
      const flip = chance(i + 0.9) > 0.5 ? ';scale:-1 1' : '';
      found.push({ x, y, size, html: `<div class="thing" style="left:${(x - size / 2).toFixed()}px;top:${(y - size).toFixed()}px;width:${size.toFixed()}px${flip}">${thingSvg(things[found.length % things.length])}</div>` });
    }
    // Nearer things stand in front.
    return `<div aria-hidden="true">${found.sort((a, b) => a.y - b.y).map((thing) => thing.html).join('')}</div>`;
  }

  /** A checkered banner over the path, where a part begins. */
  private gate({ name, from }: (typeof PARTS)[number], i: number, w: number): string {
    const to = PARTS[i + 1]?.from ?? this.levels;
    const won = Array.from({ length: to - from }, (_, k) => this.progress.stars(from + k)).reduce((a, b) => a + b, 0);
    const { x, y } = this.at(from - (i ? 0.5 : 0.95));
    return `<div class="gate" style="left:${clamp(x, 118, w - 118).toFixed()}px;top:${y.toFixed()}px"${this.progress.isOpen(from) ? ' data-open' : ''}>
      <b>${name}</b><span>${starPic()}${won} of ${(to - from) * 3}</span></div>`;
  }

  /** After a new level opens, the ball hops along the path to it. */
  private walk(): void {
    const to = this.progress.farthest;
    const from = this.seen;
    this.seen = to;
    if (from === null || from >= to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ball = this.land.querySelector<HTMLElement>('.here')!;
    const end = this.at(to);
    const hops = 4 * (to - from);
    const frames = Array.from({ length: hops * 6 + 1 }, (_, i) => {
      const { x, y } = this.at(from + ((to - from) * i) / (hops * 6));
      const up = 34 * Math.sin((Math.PI * (i % 6)) / 6);
      return { translate: `${(x - end.x).toFixed(1)}px ${(y - end.y - up).toFixed(1)}px` };
    });
    ball.animate(frames, { duration: (hops * HOP_MS) / 1.4, easing: 'linear' });
  }
}
