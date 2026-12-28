import { controls, LAYOUTS } from '../controls/Controls';
import { keyboardPic, keyLegend } from '../controls/keyboard';

/** The part of the tutorial where a player at a keyboard picks a set of keys. */
export class KeyPicker {
  readonly root = document.createElement('section');

  constructor(private readonly onChange: () => void, onDone: () => void) {
    this.root.className = 'hud-keys';
    this.root.setAttribute('aria-label', 'Choose your keys');
    this.root.hidden = true;
    this.root.innerHTML = `<h2>Choose your keys</h2><p>Try one of these. You can also change any single key in Settings.</p>
      <div class="key-sets">${LAYOUTS.map((l) => `<button type="button" data-set="${l.id}"><b>${l.name}</b>${keyboardPic(l.keys)}<small>${l.about}</small></button>`).join('')}</div>
      ${keyLegend()}<button type="button" class="keys-go">Go on</button>`;
    this.root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('button');
      if (button?.dataset.set) {
        controls.use(button.dataset.set);
        this.mark();
        this.onChange();
      } else if (button) onDone();
    });
  }

  show(on: boolean): void {
    if (this.root.hidden === !on) return;
    this.root.hidden = !on;
    if (!on) return;
    this.mark();
    this.root.querySelector<HTMLElement>('.keys-go')!.focus();
  }

  private mark(): void {
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-set]')) button.setAttribute('aria-pressed', String(button.dataset.set === controls.layout));
  }
}
