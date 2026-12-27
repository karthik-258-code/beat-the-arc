import type { PlaceStyle } from '../theme/places';

/** The painting is a little larger than the screen, so it can drift behind the level. */
const SPARE = 1.12;
const RATIO = 2016 / 864;

/** The painted land far behind the level. It sits behind the see-through game canvas. */
export class Scenery {
  private readonly image = new Image();

  constructor(place: PlaceStyle) {
    this.image.src = place.art;
    this.image.alt = '';
    this.image.className = 'scenery';
    document.body.append(this.image);
  }

  /** Both from 0 to 1: how far through the level the view is, and how high. */
  show(along: number, up: number): void {
    const height = Math.max(innerHeight, innerWidth / RATIO) * SPARE;
    const width = height * RATIO;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    this.image.style.height = `${height}px`;
    this.image.style.transform =
      `translate3d(${-(width - innerWidth) * clamp(along)}px, ${-(height - innerHeight) * (1 - clamp(up))}px, 0)`;
  }

  remove(): void {
    this.image.remove();
  }
}
