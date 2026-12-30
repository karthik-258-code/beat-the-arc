import './card.css';
import '../flow/flow.css';
import { ballById } from '../theme/balls';
import { applyColors } from '../theme/colors';
import { placeById } from '../theme/places';
import { readCard } from './card';
import { fillCard, savePicture } from './showCard';

/** What a phone shows after scanning a player card. */
export function showCardPage(code: string): void {
  const card = readCard(code);
  const root = document.createElement('main');
  root.className = 'card-page';
  applyColors(ballById(card?.ball ?? 'red'), placeById(card?.place ?? 'grass'));
  root.innerHTML = card
    ? `<div class="card-picture"></div><div class="card-buttons"><button type="button" class="booth-go" disabled>Save picture</button><a href="/">Play You Don't Know Ball</a></div>`
    : `<p>This card link is not complete. Scan the code again.</p><div class="card-buttons"><a href="/">Play You Don't Know Ball</a></div>`;
  document.body.append(root);
  if (!card) return;
  const save = root.querySelector('button')!;
  void fillCard(root, card).then((canvas) => {
    save.disabled = false;
    save.addEventListener('click', () => void savePicture(canvas));
  });
}
