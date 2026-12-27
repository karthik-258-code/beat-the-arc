import { STAR_FOR, type Progress } from '../sim/progress';
import { flagPic, lockPic, starPic } from '../theme/pictures';
import { icon } from '../theme/icons';

/** Least distance between two levels, in pixels. With more levels than fit, the map scrolls. */
const APART = 210;
const MOST_APART = 380;
const EDGE = 120;

/** Three stars, filled from the left. */
export const starsHtml = (count: number) =>
  `<span class="stars" role="img" aria-label="${count} of 3 stars">${STAR_FOR.map((_, i) => `<i${i < count ? ' data-on' : ''}>${starPic()}</i>`).join('')}</span>`;

/** The story as a path through the chosen stage, with a stop for each level. */
export class StoryMap {
  readonly dialog = document.createElement('dialog');
  private readonly trail: HTMLElement;
  private readonly land: HTMLElement;

  constructor(
    private readonly levels: number, private readonly progress: Progress,
    private readonly ball: () => HTMLElement, onPick: (level: number) => void,
  ) {
    this.dialog.className = 'story-map';
    this.dialog.setAttribute('aria-labelledby', 'map-title');
    this.dialog.innerHTML = `
      <header><button type="button" class="back">${icon('M15 4 7 12l8 8', 26)}Back</button><h2 id="map-title">Story</h2><span class="map-total"></span></header>
      <div class="trail"><div class="land"></div></div>`;
    this.trail = this.dialog.querySelector('.trail')!;
    this.land = this.dialog.querySelector('.land')!;
    this.dialog.querySelector('.back')!.addEventListener('click', () => this.dialog.close());
    this.land.addEventListener('click', (event) => {
      const stop = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-stop]');
      if (stop) onPick(Number(stop.dataset.stop));
    });
    // A mouse wheel moves the map sideways when it is wider than the screen.
    this.trail.addEventListener('wheel', (event) => {
      if (this.trail.scrollWidth > this.trail.clientWidth && !event.deltaX) this.trail.scrollLeft += event.deltaY;
    }, { passive: true });
    new ResizeObserver(() => this.draw()).observe(this.trail);
  }

  open(): void {
    if (!this.dialog.open) this.dialog.showModal();
    this.draw();
    const here = this.land.querySelector<HTMLElement>(`[data-stop="${this.progress.farthest}"]`)!;
    here.scrollIntoView({ block: 'center', inline: 'center' });
    here.focus({ preventScroll: true });
  }

  private draw(): void {
    const { clientWidth: w, clientHeight: h } = this.trail;
    if (!this.dialog.open || !w || !h) return;
    const { levels, progress } = this;
    const wide = w > h;
    const room = wide ? w : h;
    const gaps = Math.max(1, levels - 1);
    const apart = Math.min(MOST_APART, Math.max(APART, (room - EDGE * 2) / gaps));
    const long = Math.max(room, apart * gaps + EDGE * 2);
    const first = (long - apart * gaps) / 2;
    // The path swings from side to side, and climbs when the phone is upright.
    const stops = Array.from({ length: levels }, (_, i) => {
      const swing = i % 2 ? 0.34 : 0.66;
      return wide ? { x: first + i * apart, y: h * (swing - 0.04) } : { x: w * (1 - swing), y: long - first - i * apart };
    });
    const start = wide ? { x: -40, y: h * 0.86 } : { x: w * 0.7, y: long + 40 };
    const bend = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      return `M${a.x} ${a.y}C${wide ? `${mx} ${a.y} ${mx} ${b.y}` : `${a.x} ${my} ${b.x} ${my}`} ${b.x} ${b.y}`;
    };
    const roads = stops.map((stop, i) => ({ d: bend(i ? stops[i - 1] : start, stop), open: progress.isOpen(i) })).reverse();
    const [width, height] = wide ? [long, h] : [w, long];
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.stop;

    this.land.style.cssText = `width:${width}px;height:${height}px`;
    this.land.innerHTML = `<svg width="${width}" height="${height}" aria-hidden="true">
        ${['side', 'top', 'line'].map((part) => roads.map((r) => `<path class="road-${part}" d="${r.d}"${r.open ? ' data-open' : ''}/>`).join('')).join('')}</svg>
      ${stops.map((stop, i) => {
        const open = progress.isOpen(i);
        const last = i === levels - 1;
        return `<div class="stop" style="left:${stop.x}px;top:${stop.y}px"${open ? ' data-open' : ''}>
          ${last ? `<span class="finish">${flagPic()}</span>` : ''}
          <button type="button" data-stop="${i}" ${open ? '' : 'disabled'} aria-label="Level ${i + 1}, ${open ? `${progress.stars(i)} of 3 stars` : 'locked'}">${open ? i + 1 : lockPic()}</button>
          ${open ? starsHtml(progress.stars(i)) : `<small>Win a star on level ${i}</small>`}</div>`;
      }).join('')}`;
    // The chosen ball waits at the farthest level.
    this.land.querySelectorAll('.stop')[progress.farthest].prepend(this.ball());
    this.dialog.querySelector('.map-total')!.innerHTML = `${starPic()}<b>${progress.total} of ${levels * 3}</b>`;
    if (focused) this.land.querySelector<HTMLElement>(`[data-stop="${focused}"]`)?.focus({ preventScroll: true });
  }
}
