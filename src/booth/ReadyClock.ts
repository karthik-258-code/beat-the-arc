/** Counts down on this device from what the server last said. */
export class ReadyClock {
  private at: number | null = null;

  set(seconds: number | null): void {
    this.at = seconds === null ? null : performance.now() + seconds * 1000;
  }

  /** Whole seconds left, or null when no race is planned. */
  get seconds(): number | null {
    return this.at === null ? null : Math.max(0, Math.ceil((this.at - performance.now()) / 1000));
  }
}
