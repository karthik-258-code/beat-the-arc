import type { OnlineScores } from '../online/OnlineScores';
import type { StoreLike } from '../sim/leaderboard';
import { cleanName, NAME_LENGTH } from '../sim/names';

/** The same place the rooms kept their name before. */
const NAME_KEY = 'ball-game.name.v1';

/** Asks who is playing. The name goes on every leaderboard and in rooms. */
export class NameDialog {
  /** Empty until someone has said who they are. */
  name = '';
  private readonly dialog = document.createElement('dialog');
  private then: (() => void) | undefined;
  /** Changes when the window opens or closes, so a late answer is ignored. */
  private visit = 0;

  constructor(private readonly store: StoreLike, private readonly online: OnlineScores, private readonly onName: (name: string) => void) {
    this.dialog.className = 'flow-panel party name-dialog';
    this.dialog.setAttribute('aria-labelledby', 'name-title');
    document.body.append(this.dialog);
    // The start page and the game listen for keys too. Typing a name must not reach them.
    for (const type of ['keydown', 'keyup'] as const) this.dialog.addEventListener(type, (event) => event.stopPropagation());
    this.dialog.addEventListener('cancel', (event) => {
      if (!this.name) event.preventDefault();
    });
    this.dialog.addEventListener('close', () => this.visit++);
    this.name = this.last();
  }

  /** `then` runs once there is a name. */
  open(then?: () => void): void {
    if (this.dialog.open) return;
    this.then = then;
    this.visit++;
    this.dialog.innerHTML = `<h2 id="name-title">Who is playing?</h2>
      <p class="problem" role="alert"></p>
      <form><label class="field">Username
        <input name="name" maxlength="${NAME_LENGTH * 2}" autocomplete="off" spellcheck="false" required></label>
        <p class="about">It shows on the leaderboard, so do not use your full name.</p>
        <div class="panel-actions">${this.name ? '<button type="button" class="quiet">Back</button>' : ''}<button type="submit" class="go">Play</button></div></form>`;
    const input = this.dialog.querySelector('input')!;
    input.value = this.name || this.last();
    input.addEventListener('change', () => (input.value = cleanName(input.value)));
    this.dialog.querySelector('.quiet')?.addEventListener('click', () => this.dialog.close());
    this.dialog.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.take(cleanName(input.value).trim());
    });
    this.dialog.showModal();
    input.select();
  }

  /** The player left. The next one is asked again. */
  forget(): void {
    this.name = '';
    this.dialog.close();
  }

  private async take(name: string): Promise<void> {
    const problem = this.dialog.querySelector('.problem')!;
    const button = this.dialog.querySelector<HTMLButtonElement>('.go')!;
    if (!name) {
      problem.textContent = 'Use letters or numbers.';
      return;
    }
    button.disabled = true;
    const { visit } = this;
    const answer = await this.online.claim(name);
    if (visit !== this.visit) return;
    button.disabled = false;
    if (answer === 'taken') {
      problem.textContent = `Someone else is called ${name}. Try another name.`;
      this.dialog.querySelector('input')!.select();
      return;
    }
    // Without internet the name still works here, and is taken when the first score goes out.
    this.name = name;
    try {
      this.store.setItem(NAME_KEY, name);
    } catch {
      // The name still works for this visit.
    }
    const { then } = this;
    this.dialog.close();
    this.onName(name);
    then?.();
  }

  /** The last name used on this device. */
  private last(): string {
    try {
      return cleanName(this.store.getItem(NAME_KEY) ?? '').trim();
    } catch {
      return '';
    }
  }
}
