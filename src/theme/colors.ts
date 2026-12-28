import type { BallStyle } from './balls';
import type { PlaceStyle } from './places';

/** The ball colors the buttons, and the stage colors the panels. */
export function applyColors(ball: BallStyle, place: PlaceStyle): void {
  const html = document.documentElement;
  html.dataset.place = place.id;
  html.style.setProperty('--ball', ball.main);
  html.style.setProperty('--ball-light', ball.light);
  html.style.setProperty('--ball-dark', ball.dark);
  html.style.setProperty('--ball-ink', ball.ink);
  html.style.setProperty('--art', `url("${place.art}")`);
  html.style.setProperty('--ground', place.ground);
  html.style.setProperty('--edge', place.edge);
}
