import type { BallId } from '../src/theme/balls';

/** Paints a lit ball pixel by pixel. Used only by the design mockups. */
type V = [number, number, number];
const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const row = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const fbm = (x: number, y: number, z: number) =>
  noise(x, y, z) * 0.53 + noise(x * 2, y * 2, z * 2) * 0.27 + noise(x * 4, y * 4, z * 4) * 0.13 + noise(x * 8, y * 8, z * 8) * 0.07;
const lerp = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => ease(clamp((v - a) / (b - a)));
const norm = (v: V): V => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };

/** The seam of a tennis ball, which lies exactly on a unit sphere. */
const SEAM: V[] = Array.from({ length: 160 }, (_, i) => {
  const t = (i / 160) * Math.PI * 2;
  return [0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), 0.866 * Math.sin(2 * t)];
});

/** Color, and how rough, bumpy and shiny the surface is at a point. */
type Skin = { color: V; groove: number };
const LOOK: Record<BallId, { bump: number; size: number; shine: number; tight: number; skin: (p: V) => Skin }> = {
  red: { bump: 0.16, size: 34, shine: 0.5, tight: 26, skin: ([x, y, z]) => {
    const line = Math.min(Math.abs(y), Math.abs(Math.abs(y) - 0.52));
    const band = smooth(0.2, 0.19, Math.abs(y - 0.26));
    const groove = smooth(0.034, 0.018, line);
    return { color: lerp(lerp([205, 28, 22], [240, 232, 220], band * 0.96), [70, 8, 8], groove * 0.8), groove };
  } },
  basket: { bump: 0.34, size: 42, shine: 0.3, tight: 16, skin: ([x, y, z]) => {
    const line = Math.min(Math.abs(y), Math.abs(x), Math.abs(Math.hypot(y, z * 0.75) - 0.52) * 0.8 + (Math.abs(x) < 0.2 ? 1 : 0));
    const groove = smooth(0.04, 0.02, line);
    return { color: lerp([214, 98, 28], [30, 18, 14], groove), groove };
  } },
  tennis: { bump: 0.5, size: 26, shine: 0.04, tight: 6, skin: (p) => {
    let d = 9;
    for (const s of SEAM) d = Math.min(d, (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 + (p[2] - s[2]) ** 2);
    const groove = smooth(0.09, 0.06, Math.sqrt(d));
    const fuzz = fbm(p[0] * 30, p[1] * 30, p[2] * 30);
    return { color: lerp(lerp([176, 200, 30], [222, 238, 78], fuzz), [240, 240, 228], groove), groove: groove * 0.4 };
  } },
  beach: { bump: 0, size: 1, shine: 0.85, tight: 60, skin: ([x, y, z]) => {
    const a = ((Math.atan2(z, x) / Math.PI / 2 + 1) * 6) % 6;
    const colors: V[] = [[22, 104, 200], [244, 242, 236], [240, 186, 30], [244, 242, 236], [206, 44, 34], [244, 242, 236]];
    const edge = Math.min(a % 1, 1 - (a % 1)) * Math.hypot(x, z);
    const cap = smooth(0.94, 0.95, Math.abs(y));
    return { color: lerp(colors[Math.floor(a)], [244, 242, 236], cap), groove: smooth(0.03, 0.01, edge) * 0.35 };
  } },
  marble: { bump: 0, size: 1, shine: 1.2, tight: 110, skin: ([x, y, z]) => {
    const w = fbm(x * 1.6 + 4, y * 1.6, z * 1.6) * 7;
    const s = Math.sin(y * 5 + x * 2.4 + w);
    const base = lerp([6, 66, 42], [30, 150, 94], fbm(x * 3, y * 3, z * 3 + 7));
    return { color: lerp(lerp(base, [214, 246, 222], smooth(0.72, 0.98, s)), [222, 176, 70], smooth(0.93, 0.99, Math.sin(y * 4 - x * 3 + w * 1.2)) * 0.9), groove: 0 };
  } },
  bowling: { bump: 0, size: 1, shine: 1.25, tight: 130, skin: ([x, y, z]) => {
    const v = fbm(x * 2 + 9, y * 2, z * 2);
    const vein = smooth(0.09, 0, Math.abs(fbm(x * 2.2, y * 2.2 + 3, z * 2.2) - 0.5));
    let hole = 0;
    for (const [hx, hy] of [[0.02, 0.42], [0.27, 0.34], [0.1, 0.02]]) hole = Math.max(hole, z > 0 ? smooth(0.105, 0.09, Math.hypot(x - hx, y - hy)) : 0);
    return { color: lerp(lerp(lerp([40, 14, 92], [96, 44, 176], v), [170, 128, 238], vein * 0.7), [8, 3, 20], hole), groove: hole };
  } },
};
const TURN: Record<BallId, [number, number]> = { red: [0.35, 0.5], basket: [-0.35, 0.45], tennis: [0.5, 0.7], beach: [0.7, 0.45], marble: [0.4, 0.3], bowling: [0.05, 0.2] };

export function ballPicture(id: BallId, size: number): string {
  const look = LOOK[id];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const image = c.createImageData(size, size);
  const r = size / 2 - 1;
  const light = norm([-0.5, 0.72, 0.62]);
  const half = norm([light[0], light[1], light[2] + 1]);
  const [roll, tip] = TURN[id];
  const [cr, sr, ct, st] = [Math.cos(roll), Math.sin(roll), Math.cos(tip), Math.sin(tip)];
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - size / 2) / r, y = -(py + 0.5 - size / 2) / r;
      const d = Math.hypot(x, y);
      if (d > 1 + 1 / r) continue;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      // Turn the pattern, not the light.
      const y1 = y * ct + z * st, z1 = z * ct - y * st;
      const p: V = [x * cr + y1 * sr, y1 * cr - x * sr, z1];
      const { color, groove } = look.skin(p);
      let n: V = [x, y, z];
      if (look.bump) {
        const s = look.size, e = 0.35;
        const at = (a: number, b: number, k: number) => noise(p[0] * s + a, p[1] * s + b, p[2] * s + k);
        const h = at(0, 0, 0), b = look.bump * (1 - groove);
        n = norm([x - (at(e, 0, 0) - h) * b, y - (at(0, e, 0) - h) * b, z - (at(0, 0, e) - h) * b]);
      }
      const lit = n[0] * light[0] + n[1] * light[1] + n[2] * light[2];
      const day = clamp(lit * 0.82 + 0.24);
      const under = clamp(-y * 0.5 + 0.1) * (1 - z) * 0.55;
      const spec = Math.pow(clamp(n[0] * half[0] + n[1] * half[1] + n[2] * half[2]), look.tight) * look.shine * (1 - groove * 0.8);
      // A soft window of light on polished balls.
      const gloss = look.shine > 0.8 ? smooth(0.5, 0.95, y + 0.12 * x) * smooth(1, 0.86, d) * 0.22 : 0;
      const rim = Math.pow(1 - z, 4) * 0.12;
      const i = (py * size + px) * 4;
      const ink = smooth(0.955, 0.985, d);
      for (let k = 0; k < 3; k++) {
        const sky = [190, 215, 255][k], soil = [150, 120, 80][k];
        const v = color[k] * (0.13 + day * 1.02) * (1 - groove * 0.25) + soil * under * 0.5 + 255 * spec + sky * (gloss + rim);
        image.data[i + k] = mix(v, [18, 14, 16][k], ink);
      }
      image.data[i + 3] = 255 * clamp((1 - d) * r + 0.5);
    }
  }
  c.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
