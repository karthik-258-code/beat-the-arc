import type { Vec } from './constants';

/** The picture is never closer than the usual game view, or so far that the balls get hard to see. In meters. */
const NEAREST = { width: 15, height: 14 };
const FARTHEST_HEIGHT = 24;
/** Land shown in front of the first ball, and around the others. */
const AHEAD = 6;
const AROUND = 3;

/** Where a big screen looks, so that it shows the first ball and as many of the others as fit, and not what is past the ends of the land. */
export function frameRace(balls: Vec[], star: Vec, aspect: number, land: { left: number; right: number }): { x: number; y: number; height: number } {
  const nearest = Math.max(NEAREST.height, NEAREST.width / aspect);
  const inside = (x: number, height: number) => {
    const half = (height * aspect) / 2;
    return land.right - land.left < half * 2 ? (land.left + land.right) / 2 : Math.min(land.right - half, Math.max(land.left + half, x));
  };
  if (!balls.length) return { x: inside(star.x, nearest), y: star.y, height: nearest };
  const farthest = Math.max(FARTHEST_HEIGHT, nearest);
  const first = balls.reduce((a, b) => (Math.abs(star.x - b.x) < Math.abs(star.x - a.x) ? b : a));
  const way = Math.sign(star.x - first.x) || 1;
  const front = first.x + way * AHEAD;
  const behind = (b: Vec) => (front - b.x) * way + AROUND;
  const shown = balls.filter((b) => behind(b) <= farthest * aspect && Math.abs(b.y - first.y) + AROUND * 2 <= farthest);
  const ys = shown.map((b) => b.y);
  const [low, high] = [Math.min(...ys), Math.max(...ys)];
  const height = Math.min(farthest, Math.max(nearest, Math.max(...shown.map(behind)) / aspect, high - low + AROUND * 2));
  return { x: inside(front - way * (height * aspect) / 2, height), y: (low + high) / 2 + 1.5, height };
}
