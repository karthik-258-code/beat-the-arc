import type { PowerupId } from '../sim/powerups';
import type { UpgradeId } from '../sim/upgrades';

/** Our own object pictures, drawn on a 100 by 100 grid with dark ink outlines. */
const INK = '#15110f';
const defs = `<defs>
<linearGradient id="steel" x1="0" x2="1"><stop offset="0" stop-color="#5d666e"/><stop offset=".28" stop-color="#eef2f4"/><stop offset=".5" stop-color="#a3adb5"/><stop offset="1" stop-color="#474f57"/></linearGradient>
<linearGradient id="iron" x1="0" x2="1" y2=".6"><stop offset="0" stop-color="#8b9299"/><stop offset=".35" stop-color="#4a5056"/><stop offset="1" stop-color="#1c2024"/></linearGradient>
<linearGradient id="red" x1="0" x2="1"><stop offset="0" stop-color="#8d120c"/><stop offset=".3" stop-color="#f0503f"/><stop offset=".55" stop-color="#d1281c"/><stop offset="1" stop-color="#6b0c08"/></linearGradient>
<linearGradient id="gold" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#eeb02c"/><stop offset="1" stop-color="#94590a"/></linearGradient>
<linearGradient id="fire" y1="1" y2="0" x1="0" x2="0"><stop offset="0" stop-color="#fff3a0"/><stop offset=".45" stop-color="#ffa01e"/><stop offset="1" stop-color="#d42c0c"/></linearGradient>
<linearGradient id="blue" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fd0ff"/><stop offset=".5" stop-color="#2878c8"/><stop offset="1" stop-color="#0c3870"/></linearGradient>
<linearGradient id="rubber" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b6b6e"/><stop offset=".5" stop-color="#333336"/><stop offset="1" stop-color="#121214"/></linearGradient>
<radialGradient id="hot" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffb09a"/><stop offset=".3" stop-color="#e03a28"/><stop offset="1" stop-color="#5e0906"/></radialGradient></defs>`;
let n = 0;
/** Gradient names must be unique on the page. */
const pic = (body: string) => {
  const id = `p${n++}-`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="pic" viewBox="0 0 100 100" aria-hidden="true" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${(defs + body).replace(/id="/g, `id="${id}`).replace(/url\(#/g, `url(#${id}`)}</svg>`;
};
const coils = (x: number, y: number, w: number, gap: number, count: number) => {
  const back = Array.from({ length: count }, (_, i) => `M${x + w} ${y + gap * (i + 0.5)}L${x} ${y + gap * (i + 1)}`).join('');
  const front = Array.from({ length: count }, (_, i) => `M${x} ${y + gap * i}L${x + w} ${y + gap * (i + 0.5)}`).join('');
  return `<g fill="none"><path d="${back}" stroke-width="11"/><path d="${back}" stroke="#6c757c" stroke-width="6"/><path d="${front}" stroke-width="13"/><path d="${front}" stroke="#d4dbe0" stroke-width="7.5"/><path d="${front}" stroke="#fff" stroke-width="2" transform="translate(0 -2)"/></g>`;
};

export const upgradePic: Record<UpgradeId, () => string> = {
  power: () => pic(`<path d="M36 26h28v8H36z" fill="url(#steel)"/><path d="M44 12h12v14H44z" fill="url(#gold)"/><path d="M34 12h32" stroke-width="8"/><path d="M34 12h32" stroke="#c9d1d7" stroke-width="3"/>
    <path d="M27 48c0-10 6-15 14-15h18c8 0 14 5 14 15v38c0 5-3 8-8 8H35c-5 0-8-3-8-8z" fill="url(#red)"/><path d="M27 78h46M27 84h46" stroke-width="2"/><circle cx="50" cy="58" r="14" fill="#f4f0e4"/><path d="M41 63a10 10 0 0 1 14-13" fill="none" stroke="#6c757c" stroke-width="2.5"/><path d="M56 51a10 10 0 0 1 4 9" fill="none" stroke="#d1281c" stroke-width="4"/><path d="m50 59 6-6" stroke-width="3"/>`),
  weight: () => pic(`<path d="M33 40c-6-26 40-26 34 0" fill="none" stroke-width="16"/><path d="M33 40c-6-26 40-26 34 0" fill="none" stroke="#5b636a" stroke-width="10"/><path d="M36 28c5-9 21-10 27-1" fill="none" stroke="#c6cdd2" stroke-width="2.5"/>
    <path d="M32 40h36c13 7 18 20 15 34-2 10-7 18-14 18H31c-7 0-12-8-14-18-3-14 2-27 15-34z" fill="url(#iron)"/><circle cx="50" cy="66" r="15" fill="#c9281c"/><path d="M50 57v18M42 66h16" stroke="#fff" stroke-width="0"/><text x="50" y="73" text-anchor="middle" font-size="19" font-weight="800" font-family="Barlow Condensed,Arial" fill="#fff" stroke="none">20</text><path d="M25 58c1-6 4-10 8-13" fill="none" stroke="#cfd5d9" stroke-width="3"/>`),
  bounce: () => pic(`<path d="M20 84h60v9H20z" fill="url(#steel)"/>${coils(30, 24, 40, 14, 4)}<path d="M22 11h56v11H22z" fill="url(#red)"/><path d="M27 15h30" stroke="#ffb4a6" stroke-width="2"/>`),
  grip: () => pic(`<g fill="url(#rubber)">${Array.from({ length: 14 }, (_, i) => `<path d="M43 4h14l2 12H41z" transform="rotate(${(i * 360) / 14} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="38"/></g><circle cx="50" cy="50" r="29" fill="none" stroke="#77777b" stroke-width="2"/><circle cx="50" cy="50" r="21" fill="url(#steel)"/><circle cx="50" cy="50" r="7" fill="url(#iron)"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="50" cy="36" r="2.6" fill="${INK}" stroke="none" transform="rotate(${a} 50 50)"/>`).join('')}<path d="M24 36c3-7 8-11 14-13" fill="none" stroke="#a9a9ad" stroke-width="3"/>`),
};

export const powerPic: Record<PowerupId, () => string> = {
  powerball: () => pic(`<path d="M50 4c5 12 17 14 18 28 7-3 8-9 7-14 12 12 16 28 13 42-4 20-20 34-38 34S15 82 12 62c-2-14 3-25 12-33 0 7 2 11 7 13C30 26 44 20 50 4z" fill="url(#fire)"/><path d="M50 30c4 9 14 14 17 25" fill="none" stroke="#fff3a0" stroke-width="3"/><circle cx="50" cy="64" r="24" fill="url(#hot)"/><path d="M27 60c14 8 32 8 46 0" fill="none" stroke="#5e0906" stroke-width="3"/><path d="M36 52c2-4 6-7 10-8" fill="none" stroke="#fff" stroke-width="4"/>`),
  double: () => pic(`<g fill="#f3f5f6"><path d="M38 60C24 60 8 50 4 26c10 6 16 6 24 5-5-3-8-8-9-15 14 8 24 20 27 34z"/><path d="M62 60c14 0 30-10 34-34-10 6-16 6-24 5 5-3 8-8 9-15-14 8-24 20-27 34z"/></g><path d="M12 36c7 7 15 10 26 12M88 36c-7 7-15 10-26 12" fill="none" stroke="#9aa5ad" stroke-width="2.5"/><circle cx="50" cy="60" r="23" fill="url(#blue)"/><path d="m39 63 11-10 11 10M39 74l11-10 11 10" fill="none" stroke="#fff" stroke-width="5"/>`),
  rewind: () => pic(`<path d="M43 6h14v13H43z" fill="url(#gold)"/><path d="m73 20 8 8" stroke-width="10"/><path d="m73 20 8 8" stroke="#d99a22" stroke-width="5"/><circle cx="50" cy="55" r="37" fill="url(#gold)"/><circle cx="50" cy="55" r="28" fill="#f7f3e8"/>${Array.from({ length: 12 }, (_, i) => `<path d="M50 31v${i % 3 ? 3 : 6}" stroke-width="2.5" transform="rotate(${i * 30} 50 55)"/>`).join('')}<path d="M50 55 38 45" stroke-width="4"/><path d="M66 55a16 16 0 1 1-6-12.500" fill="none" stroke="#6a35c9" stroke-width="5"/><path d="m64 34-2 12-11-3z" fill="#6a35c9" stroke="none"/><circle cx="50" cy="55" r="3" fill="${INK}"/>`),
  superBounce: () => pic(`<path d="M22 60 14 92M78 60l8 32M50 66v26" stroke-width="10"/><path d="M22 60 14 92M78 60l8 32M50 66v26" stroke="#aeb8bf" stroke-width="5"/><ellipse cx="50" cy="60" rx="44" ry="15" fill="#13804e"/><ellipse cx="50" cy="57" rx="35" ry="10" fill="#26292c"/><path d="M50 6 72 28H60v24H40V28H28z" fill="url(#gold)"/><path d="M44 28v18" stroke="#fff6cf" stroke-width="3"/>`),
  superSpeed: () => pic(`<g transform="rotate(48 50 50)"><path d="M41 74c-4 9-1 16 9 24 10-8 13-15 9-24z" fill="url(#fire)"/><path d="M34 50 18 68v14l18-8zM66 50l16 18v14l-18-8z" fill="url(#red)"/><path d="M50 2c14 12 19 28 17 46l-4 28H37l-4-28C31 30 36 14 50 2z" fill="url(#steel)"/><path d="M50 2c7 6 11.500 13 14.500 21h-29C38.500 15 43 8 50 2z" fill="url(#red)"/><circle cx="50" cy="40" r="8.500" fill="url(#blue)"/></g>`),
};
export const coin = () => pic(`<circle cx="50" cy="50" r="44" fill="url(#gold)" stroke-width="6"/><circle cx="50" cy="50" r="30" fill="none" stroke="#94590a" stroke-width="4"/><path d="m50 31 6 12 13 2-10 9 3 13-12-6-12 6 3-13-10-9 13-2z" fill="#fff0a8" stroke="#94590a"/>`);

/** Pictures for the buttons on the start page. */
export const lockPic = () => pic(`<path d="M31 48V32a19 19 0 0 1 38 0v16" fill="none" stroke-width="17"/><path d="M31 48V32a19 19 0 0 1 38 0v16" fill="none" stroke="#c9d1d7" stroke-width="10"/><path d="M20 46h60v46H20z" fill="url(#gold)"/><circle cx="50" cy="64" r="7" fill="${INK}"/><path d="M50 66v13" stroke-width="7"/>`);
export const trophyPic = () => pic(`<path d="M26 20H8c0 20 8 30 24 32M74 20h18c0 20-8 30-24 32" fill="none" stroke-width="12"/><path d="M26 20H8c0 20 8 30 24 32M74 20h18c0 20-8 30-24 32" fill="none" stroke="#e0a520" stroke-width="6"/><path d="M24 10h52c0 30-4 50-26 54-22-4-26-24-26-54z" fill="url(#gold)"/><path d="M44 62h12v16H44z" fill="url(#gold)"/><path d="M28 78h44v14H28z" fill="url(#iron)"/><path d="M35 18c0 16 2 26 8 34" fill="none" stroke="#fff6cf" stroke-width="4"/>`);
export const bookPic = () => pic(`<path d="M50 24C38 14 22 12 8 14v64c14-2 30 0 42 10 12-10 28-12 42-10V14c-14-2-30 0-42 10z" fill="#f7f3e8"/><path d="M50 24v64" /><path d="M18 28c8 0 16 1 23 5M18 42c8 0 16 1 23 5M18 56c8 0 16 1 23 5" fill="none" stroke="#8b9299"/><path d="M62 40a9 9 0 1 1 13 8c-3 2-4 3-4 7M71 65v1" fill="none" stroke="#d1281c" stroke-width="6"/>`);
export const gearPic = () => pic(`<g fill="url(#steel)">${Array.from({ length: 8 }, (_, i) => `<path d="M41 5h18l3 18H38z" transform="rotate(${i * 45} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="31" fill="url(#steel)"/><circle cx="50" cy="50" r="13" fill="#23272b"/>`);
export const speakerPic = (on: boolean) => pic(`<path d="M10 36h18l24-22v72L28 64H10z" fill="url(#steel)"/>${on ? '<path d="M64 36c8 8 8 20 0 28M76 24c15 15 15 37 0 52" fill="none" stroke-width="11"/><path d="M64 36c8 8 8 20 0 28M76 24c15 15 15 37 0 52" fill="none" stroke="#58b8ff" stroke-width="5"/>' : '<path d="m66 38 24 24M90 38 66 62" stroke-width="13"/><path d="m66 38 24 24M90 38 66 62" stroke="#f0503f" stroke-width="7"/>'}`);
export const flagPic = () => pic(`<path d="M22 8v86" stroke-width="10"/><path d="M22 8v86" stroke="#c9d1d7" stroke-width="4"/><path d="M27 12h58L72 34l13 22H27z" fill="#f3f5f6"/><path d="M27 12h15v15H27zM57 12h14v15H57zM42 27h15v14H42zM27 41h15v15H27zM57 41h14v15H57z" fill="${INK}" stroke="none"/>`);
export const starPic = () => pic(`<path d="m50 5 13 29 32 4-24 21 7 32-28-16-28 16 7-32L5 38l32-4z" fill="url(#gold)" stroke-width="5"/><path d="m50 18 7 18" fill="none" stroke="#fff6cf" stroke-width="4"/>`);

/** The power pictures as images, ready to draw into the level. */
export const powerImages = Object.fromEntries(
  Object.entries(powerPic).map(([id, draw]) => {
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(draw().replace('<svg ', '<svg width="100" height="100" '))}`;
    return [id, image];
  }),
) as Record<PowerupId, HTMLImageElement>;
