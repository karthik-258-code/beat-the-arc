import { STAR_FOR, type Progress } from '../sim/progress';
import { icon } from '../theme/icons';
import { flagPic, lockPic, starPic } from '../theme/pictures';
import type { PlaceId, PlaceStyle } from '../theme/places';

/** The three parts of the story, and the first level of each, counting from 0. */
const PARTS = [
  { name: 'First bounces', from: 0 },
  { name: 'The long road', from: 3 },
  { name: 'To the summit', from: 7 },
];
/** Pixels up the map from one level to the next, and more where a gate stands between. */
const CLIMB = 122;
const GATE_ROOM = 100;
/** Room above the last level and below the first. */
const SKY = 190;
const FOOT = 190;
/** How far the path swings from side to side. */
const WIDEST_SWING = 300;
const HOP_MS = 420;

type Point = { x: number; y: number };

/** Three stars, filled from the left. */
export const starsHtml = (count: number) =>
  `<span class="stars" role="img" aria-label="${count} of 3 stars">${STAR_FOR.map((_, i) => `<i${i < count ? ' data-on' : ''}>${starPic()}</i>`).join('')}</span>`;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
/** Straight lines through one side-to-side position for each level. */
const through = (sides: number[]) => (t: number) => {
  const at = clamp(t, 0, sides.length - 1);
  const i = Math.min(sides.length - 2, Math.floor(at));
  return sides[i] + (sides[i + 1] - sides[i]) * (at - i);
};
const lavaSides = through([-0.35, 0.55, 0.95, 0.1, -0.85, -0.4, 0.6, -0.15, -0.95, 0.2]);
const moonSides = through([-0.7, 0.15, 0.95, 0.3, -0.6, -1, -0.1, 0.8, 0.2, -0.6]);

/**
 * The shape of the path on each stage. `t` is 0 at the first level, 1 at the second and so on.
 * `x` runs from -1 at the left to 1 at the right. `up` lifts the path, in pixels.
 */
const PATHS: Record<PlaceId, { x: (t: number) => number; up?: (t: number) => number }> = {
  // Easy bends.
  grass: { x: (t) => Math.sin(t * 1.15 - 0.7) },
  // One long sweep along the shore.
  sand: { x: (t) => 0.8 * Math.sin(t * 0.62 - 1.9) + 0.2 * Math.sin(t * 2.3) },
  // Hairpins up a cliff.
  canyon: { x: (t) => (Math.asin(0.97 * Math.sin(Math.PI * (t - 0.5))) / 1.326) * 0.95 },
  // Levels near the middle, with a wide float out to one side and then the other between them.
  clouds: { x: (t) => 0.28 * Math.sin(t * 2.1) + 0.7 * Math.sin(Math.PI * t) },
  // Wide ski turns.
  ice: { x: (t) => Math.sin((Math.PI / 2) * (t - 0.5)) },
  // Straight legs over broken ground.
  lava: { x: lavaSides },
  // Long, high jumps from level to level.
  moon: { x: moonSides, up: (t) => 46 * Math.abs(Math.sin(Math.PI * t)) },
};

/** The story as a path that winds up through the chosen stage, with a button for each level. */
export class StoryMap {
  readonly dialog = document.createElement('dialog');
  private readonly trail: HTMLElement;
  private readonly land: HTMLElement;
  private readonly home: HTMLElement;
  /** Where the ball stood on each stage when its map was last seen, so it can walk on from there. */
  private readonly seen = new Map<PlaceId, number>();

  constructor(
    private readonly levels: number, private readonly progress: Progress, private readonly id: (place: PlaceId, level: number) => number,
    private readonly ball: () => HTMLElement, private readonly place: () => PlaceStyle, onPick: (level: number) => void,
  ) {
    this.dialog.className = 'story-map';
    this.dialog.setAttribute('aria-labelledby', 'map-title');
    this.dialog.innerHTML = `
      <header><button type="button" class="back">${icon('M15 4 7 12l8 8', 26)}Back</button><h2 id="map-title"></h2><span class="map-total"></span></header>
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
    this.stop(this.farthest).focus({ preventScroll: true });
    this.walk();
  }

  /** The number of this stage's first level, as stars are kept. */
  private get first(): number {
    return this.id(this.place().id, 0);
  }

  /** The farthest open level on this stage, counting from 0. */
  private get farthest(): number {
    return this.progress.farthest(this.first) - this.first;
  }

  private stop(level: number): HTMLElement {
    return this.land.querySelector<HTMLElement>(`[data-stop="${level}"]`)!;
  }

  private showBall(behavior: ScrollBehavior): void {
    this.stop(this.farthest).scrollIntoView({ block: 'center', behavior });
  }

  /** The way back shows up when the player's level is out of sight. */
  private offerHome(): void {
    const stop = this.land.querySelector(`[data-stop="${this.farthest}"]`)?.getBoundingClientRect();
    const view = this.trail.getBoundingClientRect();
    this.home.hidden = !stop || (stop.bottom > view.top && stop.top < view.bottom);
  }

  /** Where the path is at `t`, which is 0 at the first level, 1 at the second and so on. */
  private at(t: number): Point {
    const { clientWidth: w } = this.trail;
    const swing = Math.min(WIDEST_SWING, w / 2 - 74);
    const path = PATHS[this.place().id];
    const gates = PARTS.slice(1).reduce((sum, { from }) => sum + clamp(t - from + 1, 0, 1) * GATE_ROOM, 0);
    return { x: w / 2 + swing * path.x(t), y: this.height - FOOT - t * CLIMB - gates - (path.up?.(t) ?? 0) };
  }

  private get height(): number {
    return Math.max(this.trail.clientHeight, SKY + FOOT + (this.levels - 1) * CLIMB + (PARTS.length - 1) * GATE_ROOM);
  }

  private line(from: number, to: number): string {
    const steps = Math.max(1, Math.round((to - from) * 24));
    return Array.from({ length: steps + 1 }, (_, i) => {
      const { x, y } = this.at(from + ((to - from) * i) / steps);
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join('');
  }

  private draw(): void {
    const { clientWidth: w, clientHeight: h } = this.trail;
    if (!this.dialog.open || !w || !h) return;
    const { levels, progress, height, first, farthest: here } = this;
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.stop;

    this.land.style.cssText = `width:${w}px;height:${height}px;background-image:url("${this.place().map}");background-position:${this.place().id === 'sand' ? 74 : 50}% 50%`;
    this.land.innerHTML = `<svg class="map-land" width="${w}" height="${height}" aria-hidden="true">
        <path class="road-side" d="${this.line(-1.7, levels - 1)}"/><path class="road-ahead" d="${this.line(-1.7, levels - 1)}"/>
        <path class="road-dots" d="${this.line(here, levels - 1)}"/>
        <path class="road-done" d="${this.line(-1.7, here)}"/><path class="road-stripes" d="${this.line(-1.7, here)}"/></svg>
      ${PARTS.map((part, i) => this.gate(part, i, w)).join('')}
      ${Array.from({ length: levels }, (_, i) => {
        const { x, y } = this.at(i);
        const open = progress.isOpen(first + i);
        const state = i === here ? ' data-here' : progress.stars(first + i) === 3 ? ' data-full' : '';
        return `<div class="stop" style="left:${x.toFixed()}px;top:${y.toFixed()}px"${open ? ' data-open' : ''}${state}>
          ${i === levels - 1 ? `<span class="finish"${x > this.trail.clientWidth / 2 ? ' data-left' : ''}>${flagPic()}</span>` : ''}
          <button type="button" data-stop="${i}" ${open ? '' : 'disabled'} aria-label="Level ${i + 1}, ${open ? `${progress.stars(first + i)} of 3 stars` : `locked. Win a star on level ${i} first`}">${i + 1}${open ? '' : `<i class="lock">${lockPic()}</i>`}</button>
          ${open ? starsHtml(progress.stars(first + i)) : ''}</div>`;
      }).join('')}`;
    // The chosen ball waits at the farthest level.
    this.land.querySelector('.stop[data-here]')!.prepend(this.ball());
    this.dialog.querySelector('h2')!.textContent = this.place().name;
    this.dialog.querySelector('.map-total')!.innerHTML = `${starPic()}<b>${progress.total(first)} of ${levels * 3}</b>`;
    if (focused) this.stop(Number(focused))?.focus({ preventScroll: true });
    this.offerHome();
  }

  /** A sign over the path, where a part begins. */
  private gate({ name, from }: (typeof PARTS)[number], i: number, w: number): string {
    const to = PARTS[i + 1]?.from ?? this.levels;
    const won = Array.from({ length: to - from }, (_, k) => this.progress.stars(this.first + from + k)).reduce((a, b) => a + b, 0);
    const t = from - (i ? 0.5 : 0.95);
    const { x } = this.at(t);
    const y = this.at(t).y + (PATHS[this.place().id].up?.(t) ?? 0);
    return `<div class="gate" style="left:${clamp(x, 118, w - 118).toFixed()}px;top:${y.toFixed()}px"${this.progress.isOpen(this.first + from) ? ' data-open' : ''}>
      <b>${name}</b><span>${starPic()}${won} of ${(to - from) * 3}</span></div>`;
  }

  /** After a new level opens, the ball hops along the path to it. */
  private walk(): void {
    const to = this.farthest;
    const { id } = this.place();
    const from = this.seen.get(id);
    this.seen.set(id, to);
    if (from === undefined || from >= to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
