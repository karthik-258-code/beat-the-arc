import './keyboard.css';
import { icon, POWER_ORDER, POWERUPS } from '../theme/icons';
import { ACTIONS, keyLabel, type Action, type Keys } from './Controls';

type KeyInfo = { id: Action; name: string; path: string; color?: string };

/** Every key with a job, in groups. Powers use their own icons. */
export const KEY_GROUPS: { name: string; keys: KeyInfo[] }[] = [
  { name: 'Jump', keys: [{ id: 'left', name: 'Left', path: 'M20 12H4M10 6l-6 6 6 6' }, { id: 'right', name: 'Right', path: 'M4 12h16M14 6l6 6-6 6' }] },
  { name: 'Powers', keys: POWER_ORDER.map((id) => ({ id, name: POWERUPS[id].name, path: POWERUPS[id].path, color: POWERUPS[id].color })) },
  { name: 'Other', keys: [{ id: 'cancel', name: 'Cancel jump', path: 'M6 6l12 12M18 6 6 18' }, { id: 'sound', name: 'Sound', path: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6' }] },
];
const INFO = new Map(KEY_GROUPS.flatMap((g) => g.keys).map((k) => [k.id, k]));

const ROWS = [
  ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], ['KeyQ', 'KeyW', 'KeyE'], ['KeyA', 'KeyS', 'KeyD'], ['KeyZ', 'KeyX', 'KeyC'],
];

/** A small picture of the left side of a keyboard, with the job of each key on it. */
export function keyboardPic(keys: Keys): string {
  const job = (code: string) => ACTIONS.find((a) => keys[a] === code);
  // Sound is left out: nobody needs it to play.
  const others = ACTIONS.filter((a) => a !== 'sound' && !ROWS.flat().includes(keys[a])).map((a) => keys[a]);
  const cap = (code: string) => {
    const info = INFO.get(job(code)!);
    const look = info ? ` data-on style="--power:${info.color ?? '#4a545c'}"` : '';
    return `<span${look}>${keyLabel(code)}${info && !code.startsWith('Arrow') ? icon(info.path, 15) : ''}</span>`;
  };
  return `<span class="keyboard" aria-hidden="true">${[...ROWS, others].map((row) => `<span>${row.map(cap).join('')}</span>`).join('')}</span>`;
}

/** What the signs on the keys mean. */
export function keyLegend(): string {
  return `<ul class="key-legend">${KEY_GROUPS.flatMap((g) => g.keys).filter((k) => k.id !== 'sound')
    .map((k) => `<li><i style="--power:${k.color ?? '#4a545c'}">${icon(k.path, 15)}</i>${k.id === 'left' || k.id === 'right' ? `Jump ${k.id}` : k.name}</li>`).join('')}</ul>`;
}
