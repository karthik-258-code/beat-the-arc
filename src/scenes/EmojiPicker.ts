import { EMOJIS } from '../party/protocol';

/** Finger travel below this is a tap, which leaves the choices open. */
const TAP_PX = 14;
/** A finger this near the middle of an emoji is on it. */
const REACH_PX = 42;

/** Two arcs around the button: three emojis near it and five farther out. In pixels, x toward the screen, y up. */
const SPOTS = EMOJIS.map((_, i) => {
  const [far, degrees] = i < 3 ? [92, i * 45] : [162, (i - 3) * 22.5];
  const a = (degrees * Math.PI) / 180;
  return { x: Math.cos(a) * far, y: Math.sin(a) * far };
});

/**
 * A button that fans out emojis. Press, drag onto one and let go. A tap keeps the fan open,
 * so an emoji can also be picked with a second tap or from the keyboard.
 */
export class EmojiPicker {
  readonly root = document.createElement('div');
  private readonly main: HTMLButtonElement;
  private readonly options: HTMLButtonElement[];
  private drag: { id: number; x: number; y: number; moved: boolean; wasOpen: boolean } | null = null;
  private readonly stop = new AbortController();

  constructor(private readonly side: 'left' | 'right', private readonly onPick: (n: number) => void) {
    this.root.className = 'hud-emoji';
    this.root.dataset.side = side;
    this.root.innerHTML = `<button type="button" class="emoji-main" aria-label="Emojis" aria-expanded="false">😀</button>
      <div class="emoji-fan" role="group" aria-label="Pick an emoji">${EMOJIS.map((e, i) => `<button type="button" style="--x:${SPOTS[i].x.toFixed(1)}px;--y:${(-SPOTS[i].y).toFixed(1)}px" data-emoji="${i}">${e}</button>`).join('')}</div>`;
    this.main = this.root.querySelector('.emoji-main')!;
    this.options = [...this.root.querySelectorAll<HTMLButtonElement>('[data-emoji]')];
    this.open(false);

    const { signal } = this.stop;
    this.main.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.drag) return;
      event.preventDefault();
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, wasOpen: this.isOpen };
      this.open(true);
    }, { signal });
    addEventListener('pointermove', (event) => {
      const { drag } = this;
      if (drag?.id !== event.pointerId) return;
      drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > TAP_PX;
      this.light(this.under(event));
    }, { signal });
    addEventListener('pointerup', (event) => {
      const { drag } = this;
      if (drag?.id !== event.pointerId) return;
      this.drag = null;
      const option = this.under(event);
      if (option) this.pick(option);
      else if (drag.moved || drag.wasOpen) this.open(false);
    }, { signal });
    addEventListener('pointercancel', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      this.drag = null;
      this.open(false);
    }, { signal });
    // A press anywhere else closes the fan and still does what it was meant to.
    addEventListener('pointerdown', (event) => {
      if (this.isOpen && !this.root.contains(event.target as Node)) this.open(false);
    }, { signal, capture: true });
    this.root.addEventListener('click', (event) => {
      const option = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-emoji]');
      if (option && this.isOpen) this.pick(option);
      // Detail is 0 when the keyboard made the click.
      else if (event.target === this.main && event.detail === 0) this.open(!this.isOpen);
    }, { signal });
  }

  remove(): void {
    this.stop.abort();
    this.root.remove();
  }

  private get isOpen(): boolean {
    return this.root.hasAttribute('data-open');
  }

  private open(open: boolean): void {
    this.root.toggleAttribute('data-open', open);
    this.main.setAttribute('aria-expanded', String(open));
    this.options.forEach((option) => (option.tabIndex = open ? 0 : -1));
    this.light(null);
  }

  private pick(option: HTMLButtonElement): void {
    this.open(false);
    option.blur();
    this.onPick(Number(option.dataset.emoji));
  }

  private light(option: HTMLButtonElement | null): void {
    for (const o of this.options) o.toggleAttribute('data-lit', o === option);
  }

  /** By where each emoji ends up, so a quick drag works while the fan is still opening. */
  private under(event: PointerEvent): HTMLButtonElement | null {
    const box = this.main.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2) * (this.side === 'left' ? 1 : -1);
    const y = box.top + box.height / 2 - event.clientY;
    const away = SPOTS.map((spot) => Math.hypot(spot.x - x, spot.y - y));
    const nearest = away.indexOf(Math.min(...away));
    return away[nearest] <= REACH_PX ? this.options[nearest] : null;
  }
}
