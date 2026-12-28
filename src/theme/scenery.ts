import type { PlaceId } from './places';

/** What the story map is made of on each stage. */
export type MapLand = {
  /** Color of each part of the land, from the bottom of the map up. */
  parts: [string, string, string];
  /** Things standing beside the path, drawn on a 100 by 100 grid with their feet at the bottom. */
  things: string[];
};

const INK = '#15110f';
const shadow = '<ellipse cx="52" cy="93" rx="38" ry="7" fill="#0003" stroke="none"/>';
const rock = (light: string, dark: string) =>
  `<path d="M14 92 22 64 42 48 66 54 86 76 90 92z" fill="${light}"/><path d="M42 48 50 70 40 92H14L22 64z" fill="${dark}"/><path d="m66 54-6 16 14 22" fill="none"/>`;
const pine = (light: string, dark: string, trunk: string) =>
  `<path d="M44 76h12v17H44z" fill="${trunk}"/><path d="M50 6 80 78H20z" fill="${light}"/><path d="M50 6 20 78h26z" fill="${dark}"/><path d="M33 47q17 9 34 0M27 62q23 11 46 0" fill="none"/>`;
const cloud = (light: string, low: string) =>
  `<path d="M20 86a17 17 0 0 1 0-34 22 22 0 0 1 40-13 19 19 0 0 1 24 20 14 14 0 0 1-2 27z" fill="${light}"/><path d="M20 86a17 17 0 0 1-15-22c14 14 60 14 88 6a14 14 0 0 1-11 16z" fill="${low}" stroke="none"/><path d="M20 86a17 17 0 0 1 0-34 22 22 0 0 1 40-13 19 19 0 0 1 24 20 14 14 0 0 1-2 27z" fill="none"/>`;

export const MAP_LAND: Record<PlaceId, MapLand> = {
  grass: {
    parts: ['#7cc04a', '#5bab52', '#8fc65a'],
    things: [
      '<path d="M44 58h13l3 35H41z" fill="#8a5a34"/><circle cx="50" cy="38" r="31" fill="#3f9a44"/><path d="M21 48a31 31 0 0 0 58 1c-14 9-40 11-58-1z" fill="#2c7738" stroke="none"/><circle cx="50" cy="38" r="31" fill="none"/><path d="M33 27q6-10 17-10" fill="none" stroke="#9fdc7f" stroke-width="5"/>',
      pine('#3f9f56', '#2a7843', '#7c5030'),
      '<path d="M10 92c-6-22 12-32 22-26 4-18 34-18 38 0 14-4 26 10 20 26z" fill="#55ad4b"/><g fill="#ffe27a" stroke-width="2"><circle cx="34" cy="76" r="5"/><circle cx="58" cy="68" r="5"/><circle cx="74" cy="82" r="5"/></g>',
    ],
  },
  sand: {
    parts: ['#ffdf9a', '#f7cd82', '#ffe7b0'],
    things: [
      '<path d="M46 92c2-24 0-40 8-58l8 3c-7 18-5 34-4 55z" fill="#a9713c"/><path d="M57 34C44 18 26 18 14 32c16-4 28-3 43 2zM57 34C50 14 62 4 78 6 68 14 62 22 57 34zM57 34c12-12 30-8 36 8-12-7-22-9-36-8zM57 34c-16 2-26 12-27 28 8-14 16-22 27-28z" fill="#3fa35a"/><circle cx="55" cy="40" r="5" fill="#6b4022"/>',
      '<path d="M48 40h6v53h-6z" fill="#f3f5f6"/><path d="M8 50C12 20 34 10 51 10s39 10 43 40z" fill="#e8483a"/><path d="M51 10C38 18 32 32 32 50h38c0-18-6-32-19-40z" fill="#fff"/><path d="M51 10v40" fill="none"/>',
      '<path d="M50 34 60 56l24 3-17 17 4 17-21-9-21 9 4-17-17-17 24-3z" fill="#ff8d5c"/><g fill="#ffd0b0" stroke="none"><circle cx="50" cy="56" r="3"/><circle cx="50" cy="70" r="3"/><circle cx="62" cy="68" r="3"/><circle cx="38" cy="68" r="3"/></g>',
    ],
  },
  canyon: {
    parts: ['#e39a5e', '#cf7a48', '#eab070'],
    things: [
      '<path d="M42 93V20a9 9 0 0 1 18 0v73z" fill="#4f9a55"/><path d="M42 66H28a10 10 0 0 1-10-10V42a6 6 0 0 1 12 0v12h12zM60 54h12V38a6 6 0 0 1 12 0v18a10 10 0 0 1-10 10H60z" fill="#4f9a55"/><path d="M51 20v68" fill="none" stroke="#2f6d3a" stroke-width="2.500"/>',
      '<path d="M16 93 24 40h10l3-24h30l4 24h9l8 53z" fill="#c8623a"/><path d="M24 40h56M21 60h62M18 78h68M36 26h32" fill="none" stroke="#8a3b26" stroke-width="4"/><path d="M16 93 24 40h10l3-24h14L42 93z" fill="#0002" stroke="none"/>',
      rock('#d98a58', '#a5522f'),
    ],
  },
  clouds: {
    parts: ['#bcd2f5', '#cfc6f2', '#ffd9d2'],
    things: [
      cloud('#ffffff', '#d5def5'),
      '<path d="M18 62h64L62 84 50 93 36 84z" fill="#a58ac0"/><path d="M12 62c4-14 72-14 76 0-8 8-68 8-76 0z" fill="#7cc46a"/><path d="M46 38h8v20h-8z" fill="#8a5a34"/><circle cx="50" cy="30" r="17" fill="#ff9fb8"/>',
      cloud('#fff3ea', '#f5c9cf'),
    ],
  },
  ice: {
    parts: ['#e3f1fc', '#c6e0f6', '#f1f8ff'],
    things: [
      `${pine('#5aa79a', '#3a8080', '#6e5140')}<path d="M50 6 61 32q-11 8-22 0zM30 54q20 10 40 0l4 10q-24 12-48 0z" fill="#fff" stroke-width="2"/>`,
      '<path d="M22 93 14 60 28 40 40 62V93z" fill="#8fc8f0"/><path d="M38 93V34L54 8l14 28v57z" fill="#c4e8ff"/><path d="M54 8v85h14V36z" fill="#7db8e8"/><path d="M66 93V66l12-14 10 18-6 23z" fill="#a8d8f8"/>',
      '<circle cx="50" cy="72" r="21" fill="#fff"/><circle cx="50" cy="42" r="15" fill="#fff"/><path d="M38 30h24M42 30V14h16v16" fill="#d1281c"/><path d="m50 43 14 4-14 3z" fill="#ff9a3c" stroke-width="2"/><circle cx="45" cy="38" r="2" fill="#15110f"/><circle cx="55" cy="38" r="2" fill="#15110f"/>',
    ],
  },
  lava: {
    parts: ['#5d3644', '#4a2a3a', '#70404a'],
    things: [
      '<path d="M8 93 34 30h32l26 63z" fill="#6d3d48"/><path d="M34 30h32l5 12-8 14-7-9-7 25-8-22-9 6-3-14z" fill="#ff8a34"/><ellipse cx="50" cy="30" rx="16" ry="6" fill="#ffd25a"/><path d="M44 20c-6-8 4-10 0-17M56 20c6-6-2-10 3-15" fill="none" stroke="#b9a3a8" stroke-width="5"/>',
      `${rock('#7a4a55', '#4c2a38')}<path d="m30 80 14-12 10 10 16-6" fill="none" stroke="#ff8a34" stroke-width="5"/>`,
      '<path d="M22 93 30 44 40 62 50 22 62 60 72 40 80 93z" fill="#40242f"/><path d="M50 22 62 60 72 40 80 93H52z" fill="#5d3440"/>',
    ],
  },
  moon: {
    parts: ['#8f97b8', '#7a82a6', '#a4abc8'],
    things: [
      '<ellipse cx="50" cy="76" rx="42" ry="16" fill="#a9b0cc"/><ellipse cx="50" cy="74" rx="31" ry="10" fill="#565d80"/>',
      '<path d="M30 70 14 93M70 70l16 23M50 72v21" stroke-width="7"/><path d="M34 48h32l8 24H26z" fill="#e0b13c"/><path d="M36 48V28l14-14 14 14v20z" fill="#eef1f8"/><circle cx="50" cy="34" r="7" fill="#4a8fd0"/><path d="M50 14V4" />',
      rock('#b4bad2', '#6d7498'),
    ],
  },
};

export const thingSvg = (body: string): string =>
  `<svg viewBox="0 0 100 100" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">${shadow}${body}</svg>`;
