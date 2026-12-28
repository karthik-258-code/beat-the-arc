import type { Timing } from './timing';

/** Counts perfect jumps in a row. A jump with nothing in reach neither adds to a combo nor ends it. */
export class Combo {
  row = 0;
  best = 0;
  perfect = 0;

  add(timing: Timing): void {
    if (timing !== 0) {
      this.row = 0;
      return;
    }
    this.perfect++;
    this.best = Math.max(this.best, ++this.row);
  }
}
