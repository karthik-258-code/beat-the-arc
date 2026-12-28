export const EMPTY_TAG = '---';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Three letters, like on an arcade machine. Works with a keyboard and by touch, without a keyboard on the screen. */
export class TagPicker {
  readonly root = document.createElement('div');
  private readonly letters = [0, 0, 0];
  private at = 0;

  constructor(private readonly done: (tag: string) => void) {
    this.root.className = 'tag-picker';
    this.root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('button');
      if (!button) return;
      const { step, place } = button.dataset;
      if (!step) {
        this.save();
        return;
      }
      this.at = Number(place);
      this.turn(Number(step));
    });
    this.draw();
  }

  get tag(): string {
    return this.letters.map((i) => LETTERS[i]).join('');
  }

  /** Returns whether the key did something. */
  key(key: string): boolean {
    const typed = key.length === 1 ? LETTERS.indexOf(key.toUpperCase()) : -1;
    if (typed >= 0) {
      this.letters[this.at] = typed;
      this.at = Math.min(2, this.at + 1);
    } else if (key === 'ArrowUp') this.turn(-1);
    else if (key === 'ArrowDown') this.turn(1);
    else if (key === 'ArrowLeft' || key === 'Backspace') this.at = Math.max(0, this.at - 1);
    else if (key === 'ArrowRight') this.at = Math.min(2, this.at + 1);
    else if (key === 'Enter') {
      this.save();
      return true;
    } else return false;
    this.draw();
    return true;
  }

  private save(): void {
    this.done(this.tag);
  }

  private turn(step: number): void {
    this.letters[this.at] = (this.letters[this.at] + step + LETTERS.length) % LETTERS.length;
    this.draw();
  }

  private draw(): void {
    const arrow = (up: boolean) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${up ? 'M5 16l7-8 7 8' : 'M5 8l7 8 7-8'}"/></svg>`;
    if (!this.root.childElementCount) {
      this.root.innerHTML = `${[0, 1, 2].map((i) => `<div><button type="button" tabindex="-1" data-place="${i}" data-step="-1" aria-label="Letter before">${arrow(true)}</button>
        <b></b><button type="button" tabindex="-1" data-place="${i}" data-step="1" aria-label="Next letter">${arrow(false)}</button></div>`).join('')}
        <button type="button" tabindex="-1" class="booth-go">Save</button>`;
    }
    this.root.querySelectorAll('b').forEach((b, i) => {
      b.textContent = LETTERS[this.letters[i]];
      b.toggleAttribute('data-now', i === this.at);
    });
  }
}
