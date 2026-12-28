import type { Vec } from './constants';

/** Farther apart than this in one frame, the ball was put back rather than flying. */
const CUT = 4;
/** Right after a jump the ball can still count as touching. */
const FIRST_POINTS = 4;

const reach = (path: Vec[]) => (path.length > 1 ? Math.abs(path[path.length - 1].x - path[0].x) : 0);

/** Remembers the path of the jump that went farthest, for the player card. */
export class BestArc {
  private best: Vec[] = [];
  private now: Vec[] | null = null;
  private jumps = 0;
  private last: Vec | null = null;

  /** Call every frame. */
  update(at: Vec, jumps: number, touching: boolean): void {
    const { last } = this;
    this.last = { x: at.x, y: at.y };
    if (this.now && last && Math.hypot(at.x - last.x, at.y - last.y) > CUT) {
      this.end();
      return;
    }
    if (jumps > this.jumps) {
      this.end();
      this.jumps = jumps;
      this.now = [last ?? this.last];
    }
    if (!this.now) return;
    this.now.push(this.last);
    if (touching && this.now.length > FIRST_POINTS) this.end();
  }

  get path(): Vec[] {
    return this.now && reach(this.now) > reach(this.best) ? this.now : this.best;
  }

  private end(): void {
    if (this.now && reach(this.now) > reach(this.best)) this.best = this.now;
    this.now = null;
  }
}
