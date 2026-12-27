import type { PartyMode } from '../sim/party';

export type GameMode = 'story' | PartyMode;

/** One shaded ball, drawn the same way in each picture. */
const ball = (x: number, y: number, r: number, light: string, main: string) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="${main}" stroke="#14110f" stroke-width="3.5"/>
  <path d="M${x - r * 0.86} ${y + r * 0.2}a${r * 0.88} ${r * 0.88} 0 0 0 ${r * 1.72} 0a${r * 1.1} ${r * 0.8} 0 0 1-${r * 1.72} 0z" fill="#0004"/>
  <ellipse cx="${x - r * 0.3}" cy="${y - r * 0.42}" rx="${r * 0.36}" ry="${r * 0.22}" fill="${light}" transform="rotate(-28 ${x - r * 0.3} ${y - r * 0.42})"/>`;
const red = ['#ffc2b8', '#df2a22'] as const;
const blue = ['#cfe6ff', '#2b74d8'] as const;
const yellow = ['#fff6c4', '#f2b01e'] as const;
const svg = (body: string) => `<svg class="pic" viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;

export const MODES: { id: GameMode; name: string; note: string; price: 0; pic: string }[] = [
  {
    id: 'story', name: 'Story', note: 'On your own, level by level', price: 0,
    pic: svg(`<path d="M6 88h26V68h26V48h36" fill="none" stroke="#14110f" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M6 88h26V68h26V48h36" fill="none" stroke="#7fae2e" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M80 42V8" stroke="#14110f" stroke-width="7" stroke-linecap="round"/><path d="M80 9l-26 9 26 10z" fill="#f2b01e" stroke="#14110f" stroke-width="3.5" stroke-linejoin="round"/>
      ${ball(20, 63, 15, ...red)}`),
  },
  {
    id: 'together', name: 'All together', note: 'With others, jump any time', price: 0,
    pic: svg(`<path d="M50 40V24M36 47 24 35M64 47l12-12" stroke="#14110f" stroke-width="11" stroke-linecap="round"/><path d="M50 40V24M36 47 24 35M64 47l12-12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
      ${ball(24, 68, 19, ...blue)}${ball(76, 68, 19, ...yellow)}${ball(50, 72, 20, ...red)}`),
  },
  {
    id: 'turns', name: 'Take turns', note: 'With others, one jump each', price: 0,
    pic: svg(`<path d="M30 40C36 8 70 8 76 34" fill="none" stroke="#14110f" stroke-width="12" stroke-linecap="round"/><path d="M30 40C36 8 70 8 76 34" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M62 31l15 14 9-18z" fill="#fff" stroke="#14110f" stroke-width="3.5" stroke-linejoin="round"/>
      ${ball(28, 68, 22, ...red)}${ball(74, 71, 19, ...blue)}`),
  },
];

export const modeById = (id: GameMode) => MODES.find((m) => m.id === id)!;
