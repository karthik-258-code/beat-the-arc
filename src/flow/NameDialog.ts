import cover from '../assets/art/cover.webp';
import logo from '../assets/art/logo.webp';
import type { OnlineScores, SignIn } from '../online/OnlineScores';
import type { StoreLike } from '../sim/leaderboard';
import { cleanName, NAME_LENGTH } from '../sim/names';
import { ballLight, ballSkin } from '../theme/ballArt';
import { starPic } from '../theme/pictures';

/** The same place the rooms kept their name before. */
const NAME_KEY = 'ball-game.name.v1';

/** The jump on the cover, in steps of its picture, which is 1600 by 900. */
const ARC = 'M890 496Q1010 110 1120 285';

/** The picture behind the title, with a ball that jumps from the canyon over the volcano and lands on a star. */
const scene = () => `<div class="cover" aria-hidden="true"><img src="${cover}" alt="" draggable="false">
  <svg viewBox="0 0 1600 900"><path class="cover-arc" d="${ARC}" pathLength="100"/>
    <g class="cover-star"><svg x="1085" y="250" width="70" height="70" viewBox="0 0 100 100">${starPic()}</svg></g>
    <g class="cover-ball" style="offset-path: path('${ARC}')"><image class="cover-skin" href="${ballSkin('red').toDataURL()}" x="-29" y="-29" width="58" height="58"/><image href="${ballLight('red').toDataURL()}" x="-29" y="-29" width="58" height="58"/></g></svg></div>`;

const PROBLEMS: Partial<Record<SignIn, (name: string) => string>> = {
  wrong: (name) => `${name} has another birthday. Try again, or choose another name.`,
  locked: (name) => `Too many wrong tries for ${name}. Wait a while, or choose another name.`,
  taken: (name) => `${name} belongs to another device. Sign in there once, or choose another name.`,
};

/** The title screen. It asks who is playing, and signs them up or in. The name goes on every leaderboard and in rooms. */
export class NameDialog {
  /** Empty until someone has said who they are. */
  name = '';
  private readonly dialog = document.createElement('dialog');
  private then: (() => void) | undefined;
  /** Changes when the window opens or closes, so a late answer is ignored. */
  private visit = 0;

  constructor(private readonly store: StoreLike, private readonly online: OnlineScores, private readonly onName: (name: string) => void) {
    this.dialog.className = 'title-screen';
    this.dialog.setAttribute('aria-label', "You Don't Know Ball. Who is playing?");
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
    this.dialog.innerHTML = `${scene()}<div class="title"><img class="logo" src="${logo}" alt="You Don't Know Ball" width="1400" height="669" draggable="false">
      <form class="title-form"><label for="who">Username</label><label for="code">Birthday</label>
        <div class="title-bar"><input id="who" name="name" maxlength="${NAME_LENGTH * 2}" autocomplete="username" spellcheck="false" required aria-describedby="who-about">
          <input id="code" name="code" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="DDMM" title="Four digits: day and month" autocomplete="current-password" required aria-describedby="who-about">
          <button type="submit" class="go">Prove it</button></div>
        <p class="problem" role="alert"></p>
        <p id="who-about">5 March is 0503. New here? This signs you up. Everyone sees your name, so do not use your full name. Coins stay on this device.</p>
        ${this.name ? '<button type="button" class="quiet">Back</button>' : ''}</form></div>`;
    const input = this.dialog.querySelector<HTMLInputElement>('#who')!;
    const code = this.dialog.querySelector<HTMLInputElement>('#code')!;
    code.addEventListener('input', () => (code.value = code.value.replace(/[^0-9]/g, '')));
    input.value = this.name || this.last();
    input.addEventListener('change', () => (input.value = cleanName(input.value)));
    this.dialog.querySelector('.quiet')?.addEventListener('click', () => this.dialog.close());
    this.dialog.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.take(cleanName(input.value).trim(), code.value);
    });
    this.dialog.showModal();
    // A name is there already, so only the birthday is missing.
    if (input.value && !this.name) code.focus();
    else input.select();
  }

  /** The player left. The next one is asked again. */
  forget(): void {
    this.name = '';
    this.dialog.close();
  }

  private async take(name: string, code: string): Promise<void> {
    const problem = this.dialog.querySelector('.problem')!;
    const button = this.dialog.querySelector<HTMLButtonElement>('.go')!;
    if (!name) {
      problem.textContent = 'Use letters or numbers.';
      return;
    }
    button.disabled = true;
    const { visit } = this;
    const answer = await this.online.signIn(name, code);
    if (visit !== this.visit) return;
    button.disabled = false;
    const wrong = PROBLEMS[answer];
    if (wrong) {
      problem.textContent = wrong(name);
      this.dialog.querySelector<HTMLInputElement>(answer === 'wrong' ? '#code' : '#who')!.select();
      return;
    }
    // Without internet nobody can check the birthday. The name still works here, and is checked when the first score goes out.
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
