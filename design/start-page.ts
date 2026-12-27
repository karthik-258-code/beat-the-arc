import { controls } from '../src/controls/Controls';
import type { PowerupId } from '../src/sim/powerups';
import type { UpgradeId } from '../src/sim/upgrades';
import { BALLS, ballById, type BallId } from '../src/theme/balls';
import { icon, POWER_ORDER, POWERUPS, UPGRADES } from '../src/theme/icons';
import { placeById, PLACES, type PlaceId } from '../src/theme/places';
import { ballPicture } from './ballPicture';
import { coin, powerPic, upgradePic } from './pictures';

/** Design mockups of the start page. Nothing here is part of the game. */
type Tab = 'ball' | 'place' | 'powers' | 'upgrades' | 'controls';
const TABS: Tab[] = ['ball', 'place', 'powers', 'upgrades', 'controls'];
const NAMES: Record<Tab, string> = { ball: 'Ball', place: 'Place', powers: 'Power', upgrades: 'Upgrades', controls: 'Controls' };
const DESIGNS = { a: 'A. Workshop', b: 'B. Dashboard', c: 'C. Big picture' };
type Design = keyof typeof DESIGNS;

const state = {
  design: (Object.keys(DESIGNS).find((d) => d === location.hash.slice(1)) ?? 'a') as Design,
  tab: 'ball' as Tab, ball: 'red' as BallId, place: 'grass' as PlaceId, power: 'powerball' as PowerupId,
  coins: 14, levels: { power: 1, weight: 0, bounce: 2, grip: 0 } as Record<UpgradeId, number>,
};
const pictures = Object.fromEntries(BALLS.map((b) => [b.id, ballPicture(b.id, 380)])) as Record<BallId, string>;
const ballImg = (id: BallId, extra = '') => `<img class="pic" src="${pictures[id]}" alt="" ${extra}>`;
const price = (id: UpgradeId) => [2, 3, 4][state.levels[id]] ?? null;

const ICONS = {
  board: icon('M4 20V11h5v9M9 20V5h6v15M15 20v-6h5v6M2 20h20', 28),
  sound: icon('M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11', 28),
  help: icon('M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.200-1.500 2.300M12 18.500h.01', 28),
};

/** One picture card for each choice in a tab. */
function cards(tab: Tab): string {
  const card = (attr: string, on: boolean, picture: string, name: string, foot = '') =>
    `<button type="button" class="card" ${attr} aria-pressed="${on}"><span class="art">${picture}</span><b>${name}</b>${foot}</button>`;
  if (tab === 'ball') return BALLS.map((b) => card(`data-ball="${b.id}"`, b.id === state.ball, ballImg(b.id), b.name)).join('');
  if (tab === 'place') return PLACES.map((p) => card(`data-place="${p.id}"`, p.id === state.place, `<img class="view" src="${p.art}" alt="">`, p.name)).join('');
  if (tab === 'powers') return POWER_ORDER.map((id) => card(`data-power="${id}"`, id === state.power, powerPic[id](), POWERUPS[id].name)).join('');
  if (tab === 'upgrades') {
    return UPGRADES.map(({ id, name }) => {
      const cost = price(id);
      const pips = [0, 1, 2].map((i) => `<i${i < state.levels[id] ? ' class="on"' : ''}></i>`).join('');
      return card(`data-buy="${id}"`, false, `${upgradePic[id]()}<span class="pips">${pips}</span>`, name,
        `<span class="price${cost === null || cost > state.coins ? ' no' : ''}">${cost === null ? 'Full' : `${cost} ${coin()}`}</span>`);
    }).join('');
  }
  const key = (id: Parameters<typeof controls.label>[0], name: string) =>
    `<button type="button" class="card key"><span class="art"><kbd>${controls.label(id)}</kbd></span><b>${name}</b></button>`;
  return key('left', 'Left') + key('right', 'Right') + POWER_ORDER.map((id) => key(id, POWERUPS[id].name)).join('') + key('cancel', 'Cancel');
}

/** A cut through the land the ball stands on. `y` is the height of the ground at the ball. */
function land(y: number, shape: string): string {
  const p = placeById(state.place);
  const top = { grass: '#7fae2e', canyon: '#e2a661', ice: '#f4fbff' }[p.id];
  const stones = Array.from({ length: 26 }, (_, i) => {
    const r = (k: number) => Math.abs(Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1;
    return `<ellipse cx="${r(1) * 1280}" cy="${y + 60 + r(2) * 150}" rx="${8 + r(3) * 20}" ry="${5 + r(3) * 9}" fill="${r(4) < 0.5 ? '#0003' : '#fff2'}"/>`;
  }).join('');
  return `<svg class="land" viewBox="0 0 1280 720" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="soil" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${p.ground}"/><stop offset="1" stop-color="#1d1412"/></linearGradient></defs>
    <path d="${shape}V720H0z" fill="url(#soil)"/>${stones}
    <path d="${shape}" fill="none" stroke="#15110f" stroke-width="26"/><path d="${shape}" fill="none" stroke="${top}" stroke-width="18"/>
    <path d="${shape}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" transform="translate(0 -5)"/></svg>`;
}
const wallet = () => `<div class="wallet">${coin()}<b>${state.coins}</b></div>`;
const small = (picture: string, name: string) => `<button type="button" class="small">${picture}<span>${name}</span></button>`;
const tabs = (inside: (t: Tab) => string) => `<div class="tabs" role="tablist">${TABS.map((t) =>
  `<button type="button" role="tab" data-tab="${t}" aria-selected="${t === state.tab}">${inside(t)}</button>`).join('')}</div>`;
const tabPicture = (t: Tab) =>
  t === 'ball' ? ballImg(state.ball) : t === 'place' ? `<img class="view" src="${placeById(state.place).art}" alt="">`
    : t === 'powers' ? powerPic[state.power]() : t === 'upgrades' ? upgradePic.bounce() : `<kbd>${controls.label('left')}</kbd><kbd>${controls.label('right')}</kbd>`;
const chosen = (t: Tab) => ({
  ball: ballById(state.ball).name, place: placeById(state.place).name, powers: POWERUPS[state.power].name,
  upgrades: `${Object.values(state.levels).reduce((a, b) => a + b)} of 12`, controls: `${controls.label('left')} and ${controls.label('right')}`,
})[t];

const LAYOUT: Record<Design, () => string> = {
  a: () => `
    <div class="wall"></div>
    <div class="door"><img src="${placeById(state.place).art}" alt=""><i class="shutter"></i></div>
    <svg class="shop" viewBox="0 0 1280 720" aria-hidden="true" stroke="#15110f" stroke-width="4" stroke-linejoin="round">
      <path d="M0 -10h1280v70H0z" fill="#2a1f19"/>${['stroke-width="17"', 'stroke="#6b4d38" stroke-width="10"'].map((s) => `<path d="M-40 60${'l40-54 40 54'.repeat(17)}" fill="none" ${s}/>`).join('')}<path d="M-9 -9h1300v18H-9zM-9 56h1300v18H-9z" fill="#7d5a40"/>
      <path d="M40 262h230v14H40zM60 276l14 26M250 276l-14 26" fill="#8a5a35"/>
      <path d="M1010 150h230v178h-230z" fill="#a87b4e"/><g fill="#0005" stroke="none">${Array.from({ length: 60 }, (_, i) => `<circle cx="${1025 + (i % 10) * 22}" cy="${166 + Math.floor(i / 10) * 29}" r="2.500"/>`).join('')}</g>
      <path d="M1040 176c-12 8-12 24 0 30l4 76c1 10 17 10 18 0l4-76c12-6 12-22 0-30v18h-26z" fill="#b9c2c8"/>
      <path d="M1096 172h54v26h-20v84c0 8-14 8-14 0v-84h-20z" fill="#b63223"/>
      <path d="M1176 174h44v14h-15l-2 28h-10l-2-28h-15z" fill="#b9c2c8"/><path d="M1191 216h14v64h-14z" fill="#d99a22"/>
    </svg>
    <div class="spare">${BALLS.filter((b) => b.id !== state.ball).slice(0, 4).map((b) => ballImg(b.id)).join('')}</div>
    <div class="floor"></div><div class="mat"></div><div class="hero">${ballImg(state.ball)}</div>
    <header>${wallet()}<div>${small(ICONS.board, 'Scores')}${small(ICONS.sound, 'Sound')}${small(ICONS.help, 'Tutorial')}</div></header>
    <main>${tabs((t) => `<span class="art">${tabPicture(t)}</span><b>${NAMES[t]}</b>`)}<div class="cards" data-kind="${state.tab}">${cards(state.tab)}</div>
      <button type="button" class="start">Start</button></main>`,
  b: () => `
    <img class="sky" src="${placeById(state.place).art}" alt="">
    ${land(450, 'M0 500C160 505 250 400 420 412C520 420 560 452 640 452S800 420 900 380S1140 400 1280 340')}
    <div class="hero">${ballImg(state.ball)}</div>
    <header>${wallet()}<div>${small(ICONS.board, 'Scores')}${small(ICONS.sound, 'Sound')}${small(ICONS.help, 'Tutorial')}</div></header>
    <main><div class="gauges">${UPGRADES.map(({ id, name }) => {
      const turn = -120 + state.levels[id] * 80;
      return `<svg viewBox="0 0 100 100" role="img" aria-label="${name}, step ${state.levels[id]} of 3"><circle cx="50" cy="50" r="47" fill="#dfe4e7" stroke="#15110f" stroke-width="4"/><circle cx="50" cy="50" r="39" fill="#1b1e21" stroke="#15110f" stroke-width="3"/>
        <path d="M78 66A32 32 0 0 0 80 41" fill="none" stroke="#d42c1e" stroke-width="7"/>${[0, 1, 2, 3].map((i) => `<path d="M50 14v9" stroke="#fff" stroke-width="4" transform="rotate(${-120 + i * 80} 50 50)"/>`).join('')}
        <text x="50" y="79" text-anchor="middle">${name}</text><path d="M48 54 50 20l2 34z" fill="#ff4a34" stroke="#ff4a34" transform="rotate(${turn} 50 50)"/><circle cx="50" cy="50" r="6" fill="#c9d0d5"/></svg>`;
    }).join('')}</div>
      <div class="tray">${tabs((t) => `<i></i>${NAMES[t]}`)}<div class="cards" data-kind="${state.tab}">${cards(state.tab)}</div></div>
      <button type="button" class="start"><span>Start</span></button></main>`,
  c: () => `
    <img class="sky" src="${placeById(state.place).art}" alt="">
    ${land(440, 'M0 372C200 350 350 446 640 446S1040 390 1280 310')}
    <div class="hero">${ballImg(state.ball)}</div>
    <header>${wallet()}<div>${small(ICONS.board, 'Scores')}${small(ICONS.sound, 'Sound')}${small(ICONS.help, 'Tutorial')}</div></header>
    <main><div class="cards" data-kind="${state.tab}">${cards(state.tab)}</div>
      ${tabs((t) => `<span class="art">${tabPicture(t)}</span><span class="words"><small>${NAMES[t]}</small><b>${chosen(t)}</b></span>`)}
      <button type="button" class="start"><span>Start</span></button></main>`,
};

const nav = document.querySelector('nav')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
function draw(): void {
  const ball = ballById(state.ball);
  for (const k of ['main', 'light', 'dark', 'ink'] as const) stage.style.setProperty(`--${k}`, ball[k]);
  stage.className = `stage ${state.design}`;
  stage.innerHTML = LAYOUT[state.design]();
  nav.innerHTML = (Object.keys(DESIGNS) as Design[])
    .map((d) => `<button type="button" data-design="${d}" aria-pressed="${d === state.design}">${DESIGNS[d]}</button>`).join('');
}
function fit(): void {
  stage.style.scale = String(Math.min(innerWidth / 1280, (innerHeight - nav.offsetHeight) / 720));
}
document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  const { design, tab, ball, place, power, buy } = button.dataset;
  if (design) {
    state.design = design as Design;
    history.replaceState(null, '', `#${design}`);
  } else if (tab) state.tab = tab as Tab;
  else if (ball) state.ball = ball as BallId;
  else if (place) state.place = place as PlaceId;
  else if (power) state.power = power as PowerupId;
  else if (buy) {
    const cost = price(buy as UpgradeId);
    if (cost === null || cost > state.coins) return;
    state.coins -= cost;
    state.levels[buy as UpgradeId]++;
  } else return;
  draw();
  const [name, value] = Object.entries(button.dataset)[0];
  document.querySelector<HTMLElement>(`[data-${name}="${value}"]`)?.focus();
});
draw();
fit();
addEventListener('resize', fit);
