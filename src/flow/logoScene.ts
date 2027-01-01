import ball from '../assets/art/logo/ball.webp';
import base from '../assets/art/logo/base.webp';
import chunk1 from '../assets/art/logo/chunk-1.webp';
import chunk2 from '../assets/art/logo/chunk-2.webp';
import chunk3 from '../assets/art/logo/chunk-3.webp';
import dashes from '../assets/art/logo/dashes.webp';
import wholeL from '../assets/art/logo/whole-l.webp';

/** Where the ball ends: beside the broken L. */
const END = [1318, 103];
/**
 * Along the dashes, over the top of the words, onto the L, and off it. In steps of the logo, which is
 * 1400 by 669. The highest point is at 57.6% of its length and the hit at 90%, which flow.css counts on.
 */
const FLIGHT = `M24 333C90 285 160 245 225 216C400 135 560 20 780 20C960 20 1110 60 1207 166Q1262 70 ${END.join(' ')}`;

/** Each piece with its place in the logo, from tools/split_logo.py. `from` is the way back into the L. */
const CHUNKS = [
  { src: chunk1, x: 1242, y: 201, width: 54, height: 68, from: '-6px, 14px', turn: '-20deg' },
  { src: chunk2, x: 1311, y: 198, width: 87, height: 68, from: '-105px, 20px', turn: '-150deg' },
  { src: chunk3, x: 1305, y: 280, width: 48, height: 39, from: '-80px, -45px', turn: '200deg' },
];

/** The logo of the title screen. Its styles in flow.css move it. */
export const movingLogo = () => `<svg class="logo" viewBox="0 0 1400 669" width="1400" height="669" role="img" aria-label="You Don't Know Ball">
  <defs><mask id="logo-trail" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1500" height="500">
    <path class="logo-trail" d="${FLIGHT}" pathLength="1000" fill="none" stroke="#fff" stroke-width="110"/></mask></defs>
  <g class="logo-moving">
    <g class="logo-dashes"><image href="${dashes}" x="11" y="88" width="1242" height="254" mask="url(#logo-trail)"/></g>
    <g class="logo-shake"><image class="logo-base" href="${base}" x="3" y="2" width="1365" height="665"/>
      <image class="logo-whole" href="${wholeL}" x="1170" y="205" width="126" height="161"/></g>
    <path class="logo-burst" d="M1232 120l14 52 44-34-20 54 58-6-46 34 50 30-60 0 22 52-44-38-16 56-12-58-48 30 26-50-56-8 52-22-34-46 52 24z" fill="#ffe27a" stroke="#0a102c" stroke-width="8" stroke-linejoin="round"/>
    ${CHUNKS.map(({ src, x, y, width, height, from, turn }) => `<image class="logo-chunk" style="--from:${from};--turn:${turn}" href="${src}" x="${x}" y="${y}" width="${width}" height="${height}"/>`).join('')}
    <g class="logo-ball" style="--flight:path('${FLIGHT}')"><g class="logo-spin"><image href="${ball}" x="-79" y="-78" width="159" height="156"/></g></g>
  </g></svg>`;
