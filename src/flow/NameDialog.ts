import logo from '../assets/art/logo.webp';
import type { OnlineScores } from '../online/OnlineScores';
import type { StoreLike } from '../sim/leaderboard';
import { cleanName, NAME_LENGTH } from '../sim/names';

/** The same place the rooms kept their name before. */
const NAME_KEY = 'ball-game.name.v1';

/** The title screen. It asks who is playing. The name goes on every leaderboard and in rooms. */
export class NameDialog {
  /** Empty until someone has said who they are. */
  name = '';
  private readonly dialog = document.createElement('dialog');
  private then: (() => void) | undefined;
  /** Changes when the window opens or closes, so a late answer is ignored. */
  private visit = 0;

  constructor(private readonly store: StoreLike, private readonly online: OnlineScores, private readonly onName: (name: string) => void) {
    this.dialog.className = 'title-screen';
    this.dialog.setAttribute('aria-label', 'Beat the Arc. Who is playing?');
    document.body.append(this.dialog);
    // The start page and the game listen for keys too. Typing a name must not reach them.
    for (const type of ['keydown', 'keyup'] as const) this.dialog.addEventListener(type, (event) => event.stopPropagation());
    this.dialog.addEventListener('cancel', (event) => {
      if (!this.name) event.preventDefault();
    });
    this.dialog.addEventListener('close', () => this.visit++);
  }

  /** `then` runs once there is a name. */
  open(then?: () => void): void {
    if (this.dialog.open) return;
    this.then = then;
    this.visit++;
    this.dialog.classList.remove('leaving');
    this.dialog.innerHTML = `<img class="logo" src="${logo}" alt="Beat the Arc" width="1100" height="850" draggable="false">
      <form class="flow-panel party"><label class="field">Username
        <input name="name" maxlength="${NAME_LENGTH * 2}" autocomplete="off" spellcheck="false" required></label>
        <p class="problem" role="alert"></p>
        <p class="about">Everyone sees it on the leaderboard, so do not use your full name.</p>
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
    // A name is there already, so do not bring up a phone's keyboard.
    if (input.value && !this.name) this.dialog.querySelector<HTMLElement>('.go')!.focus();
    else input.select();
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
    // A name used here before is ready at once. Saving a score checks it again.
    const answer = name === this.last() ? 'ok' : await this.online.claim(name);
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
    this.onName(name);
    this.leave();
  }

  /** The logo flies off and shows the start page behind it. */
  private leave(): void {
    const { then, visit } = this;
    const end = () => {
      if (visit !== this.visit) return;
      this.dialog.close();
      then?.();
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      end();
      return;
    }
    this.dialog.classList.add('leaving');
    setTimeout(end, 420);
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
