import './card.css';
import { qrSvg } from '../booth/qr';
import { cardLink, type Card } from './card';
import { drawCard } from './drawCard';

/** Phones offer their own share sheet, which can put the picture among the photos. Computers download it. */
export async function savePicture(canvas: HTMLCanvasElement): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) return;
  const file = new File([blob], 'you-dont-know-ball-card.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // They closed the sheet. Any other problem falls back to a download.
      if ((error as Error).name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** The card and the code that takes it to a phone. */
export function cardHtml(card: Card, origin: string): string {
  return `<div class="card-picture"></div><div class="card-code">${qrSvg(cardLink(card, origin))}<p>Scan with your phone to keep this card</p></div>`;
}

export function fillCard(root: HTMLElement, card: Card): Promise<HTMLCanvasElement> {
  const drawn = drawCard(card);
  void drawn.then((canvas) => root.querySelector('.card-picture')?.replaceChildren(canvas));
  return drawn;
}

/** Opens a player card over the page. */
export function openCard(card: Card, origin = location.origin): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'flow-panel card-dialog';
  dialog.setAttribute('aria-label', 'Your player card');
  dialog.innerHTML = `<div class="card-view">${cardHtml(card, origin)}</div>
    <form method="dialog" class="panel-actions"><button type="submit" class="quiet">Close</button><button type="button" class="go" disabled>Save picture</button></form>`;
  // The game and the start page listen for keys too.
  for (const type of ['keydown', 'keyup'] as const) dialog.addEventListener(type, (event) => event.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  const save = dialog.querySelector<HTMLButtonElement>('.go')!;
  void fillCard(dialog, card).then((canvas) => {
    save.disabled = false;
    save.addEventListener('click', () => void savePicture(canvas));
  });
}
