import type { BallId } from './balls';

/**
 * Paints each ball once, pixel by pixel, as two pictures: the skin, which turns as the ball
 * rolls, and the light on it, which stays still.
 */
type V = [number, number, number];
type Finish = 'fuzz' | 'rubber' | 'gloss' | 'metal';

export const ART_SIZE = 320;

const hash = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => ease(clamp((v - a) / (b - a)));
const blend = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const norm = (v: V): V => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const row = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const fbm = (x: number, y: number, z: number) =>
  noise(x, y, z) * 0.53 + noise(x * 2, y * 2, z * 2) * 0.27 + noise(x * 4, y * 4, z * 4) * 0.13 + noise(x * 8, y * 8, z * 8) * 0.07;

/** The seam of a tennis ball, which lies exactly on a unit sphere. */
const SEAM: V[] = Array.from({ length: 160 }, (_, i) => {
  const t = (i / 160) * Math.PI * 2;
  return [0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), 0.866 * Math.sin(2 * t)];
});

/** Twelve evenly spread points for the engraved stars, each with its own flat axes. */
const G = 1.618;
const STARS = ([[0, 1, G], [0, -1, G], [0, 1, -G], [0, -1, -G], [1, G, 0], [-1, G, 0], [1, -G, 0], [-1, -G, 0], [G, 0, 1], [-G, 0, 1], [G, 0, -1], [-G, 0, -1]] as V[])
  .map((v) => {
    const at = norm(v);
    const across = norm(cross(Math.abs(at[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], at));
    return { at, across, up: cross(at, across) };
  });

const STAR_TIP = 0.36;
/** Points straight out from the side of a star's point. */
const STAR_SIDE = (() => {
  const inner = STAR_TIP * 0.42;
  const [x, y] = [inner * Math.cos(Math.PI / 5) - STAR_TIP, inner * Math.sin(Math.PI / 5)];
  return [y / Math.hypot(x, y), -x / Math.hypot(x, y)];
})();

/** Middles of the 12 dark and 20 light patches of a football. */
const PATCHES = [
  ...STARS.map(({ at }) => ({ at, dark: true })),
  ...([[1, 1, 1], [0, 1 / G, G], [1 / G, G, 0], [G, 0, 1 / G]] as V[]).flatMap(([a, b, c]) =>
    [1, -1].flatMap((i) => [1, -1].flatMap((j) => [1, -1].map((k): V => [a * i, b * j, c * k]))))
    .filter((v, i, all) => all.findIndex((w) => Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]) < 0.01) === i)
    .map((v) => ({ at: norm(v), dark: false })),
];

const CREAM: V = [244, 242, 236];
type Paint = { finish: Finish; /** Turn and tip of the pattern toward the viewer. */ pose: [number, number]; grain: number; size: number; skin: (p: V) => V };

const PAINT: Record<BallId, Paint> = {
  red: { finish: 'rubber', pose: [0.35, 0.5], grain: 0.3, size: 34, skin: ([, y]) => {
    const line = Math.min(Math.abs(y), Math.abs(Math.abs(y) - 0.52));
    const band = smooth(0.2, 0.19, Math.abs(y - 0.26));
    return blend(blend([216, 32, 25], [240, 232, 220], band), [70, 8, 8], smooth(0.034, 0.018, line) * 0.85);
  } },
  beach: { finish: 'gloss', pose: [0.7, 0.45], grain: 0, size: 1, skin: ([x, y, z]) => {
    const a = ((Math.atan2(z, x) / Math.PI / 2 + 1) * 6) % 6;
    const colors: V[] = [[22, 104, 200], CREAM, [240, 186, 30], CREAM, [206, 44, 34], CREAM];
    const edge = Math.min(a % 1, 1 - (a % 1)) * Math.hypot(x, z);
    return blend(blend(colors[Math.floor(a)], [90, 90, 100], smooth(0.02, 0.006, edge) * 0.5), CREAM, smooth(0.94, 0.95, Math.abs(y)));
  } },
  melon: { finish: 'gloss', pose: [0.6, 0.35], grain: 0, size: 1, skin: ([x, y, z]) => {
    // Jagged dark stripes run from end to end.
    const turn = (Math.atan2(z, x) / Math.PI / 2) * 9 + (fbm(x * 5 + 3, y * 7, z * 5) - 0.5) * 0.9;
    const off = Math.abs((((turn % 1) + 1) % 1) - 0.5) * 2;
    const rind = blend([104, 178, 62], [156, 212, 96], fbm(x * 6, y * 6, z * 6 + 2));
    const striped = blend(rind, [16, 74, 34], smooth(0.62, 0.44, off));
    return blend(striped, [206, 196, 120], smooth(0.975, 0.99, Math.abs(y)));
  } },
  soccer: { finish: 'rubber', pose: [0.25, 0.3], grain: 0.08, size: 40, skin: (p) => {
    let first = -1, second = -1, dark = false;
    for (const patch of PATCHES) {
      // Dark patches are a little smaller than light ones.
      const near = dot(p, patch.at) - (patch.dark ? 0.012 : 0);
      if (near > first) [second, first, dark] = [first, near, patch.dark];
      else second = Math.max(second, near);
    }
    return blend(dark ? [30, 33, 38] : [240, 242, 244], [92, 98, 106], smooth(0.022, 0.008, first - second) * (dark ? 0.5 : 0.9));
  } },
  eight: { finish: 'gloss', pose: [0.15, 0.2], grain: 0, size: 1, skin: ([x, y, z]) => {
    const disc = z > 0 ? smooth(0.5, 0.48, Math.hypot(x, y)) : 0;
    const ring = Math.min(Math.abs(Math.hypot(x, (y - 0.135) * 1.05) - 0.105), Math.abs(Math.hypot(x, (y + 0.125) * 0.98) - 0.135));
    return blend(blend([26, 28, 32], CREAM, disc), [20, 22, 26], z > 0 ? smooth(0.045, 0.03, ring) : 0);
  } },
  planet: { finish: 'gloss', pose: [0.4, 0.35], grain: 0, size: 1, skin: ([x, y, z]) => {
    const high = fbm(x * 1.9 + 5, y * 1.9 + 1, z * 1.9);
    const sea = blend([12, 58, 140], [40, 132, 214], smooth(0.3, 0.52, high));
    const soil = blend([70, 150, 66], [196, 170, 104], smooth(0.56, 0.68, high));
    const ground = blend(blend(sea, soil, smooth(0.515, 0.53, high)), [244, 250, 255], smooth(0.84, 0.88, Math.abs(y) + (high - 0.5) * 0.3));
    return blend(ground, [255, 255, 255], smooth(0.56, 0.68, fbm(x * 2.6 + 9, y * 4.4, z * 2.6 + 4)) * 0.85);
  } },
  tennis: { finish: 'fuzz', pose: [0.5, 0.7], grain: 0.5, size: 26, skin: (p) => {
    let d = 9;
    for (const s of SEAM) d = Math.min(d, (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 + (p[2] - s[2]) ** 2);
    const fuzz = fbm(p[0] * 30, p[1] * 30, p[2] * 30);
    return blend(blend([176, 200, 30], [226, 242, 84], fuzz), [244, 244, 232], smooth(0.09, 0.06, Math.sqrt(d)));
  } },
  basket: { finish: 'rubber', pose: [-0.35, 0.45], grain: 0.5, size: 42, skin: ([x, y, z]) => {
    const line = Math.min(Math.abs(y), Math.abs(x), Math.abs(Math.hypot(y, z * 0.75) - 0.52) * 0.8 + (Math.abs(x) < 0.2 ? 1 : 0));
    return blend([224, 106, 32], [30, 18, 14], smooth(0.04, 0.02, line));
  } },
  marble: { finish: 'gloss', pose: [0.4, 0.3], grain: 0, size: 1, skin: ([x, y, z]) => {
    const w = fbm(x * 1.6 + 4, y * 1.6, z * 1.6) * 7;
    const base = blend([6, 70, 44], [32, 156, 98], fbm(x * 3, y * 3, z * 3 + 7));
    const veined = blend(base, [214, 246, 222], smooth(0.72, 0.98, Math.sin(y * 5 + x * 2.4 + w)));
    return blend(veined, [222, 176, 70], smooth(0.93, 0.99, Math.sin(y * 4 - x * 3 + w * 1.2)) * 0.9);
  } },
  bowling: { finish: 'gloss', pose: [0.05, 0.2], grain: 0, size: 1, skin: ([x, y, z]) => {
    const vein = smooth(0.09, 0, Math.abs(fbm(x * 2.2, y * 2.2 + 3, z * 2.2) - 0.5));
    const base = blend(blend([44, 16, 100], [102, 48, 186], fbm(x * 2 + 9, y * 2, z * 2)), [172, 130, 240], vein * 0.7);
    let hole = 0;
    for (const [hx, hy] of [[0.02, 0.42], [0.27, 0.34], [0.1, 0.02]]) if (z > 0) hole = Math.max(hole, smooth(0.105, 0.09, Math.hypot(x - hx, y - hy)));
    return blend(base, [8, 3, 20], hole);
  } },
  magma: { finish: 'rubber', pose: [0.5, 0.3], grain: 0.35, size: 20, skin: ([x, y, z]) => {
    // Cracks glow where two fields of noise cross, hottest in the middle.
    const gap = Math.min(Math.abs(fbm(x * 2.4 + 2, y * 2.4, z * 2.4) - 0.5), Math.abs(fbm(x * 2.4, y * 2.4 + 8, z * 2.4 + 3) - 0.5));
    const crust = blend([44, 24, 26], [92, 52, 46], fbm(x * 5, y * 5, z * 5));
    return blend(blend(crust, [255, 92, 14], smooth(0.062, 0.03, gap)), [255, 232, 130], smooth(0.026, 0.006, gap));
  } },
  disco: { finish: 'metal', pose: [0.3, 0.3], grain: 0, size: 1, skin: ([x, y, z]) => {
    const row = Math.floor((Math.asin(clamp(y * 0.5 + 0.5) * 2 - 1) / Math.PI + 0.5) * 15);
    const lat = ((row + 0.5) / 15 - 0.5) * Math.PI;
    const count = Math.max(3, Math.round(30 * Math.cos(lat)));
    const turn = (Math.atan2(z, x) / Math.PI / 2 + 0.5) * count;
    const [a, b] = [turn % 1, ((Math.asin(clamp(y * 0.5 + 0.5) * 2 - 1) / Math.PI + 0.5) * 15) % 1];
    const pick = hash(row, Math.floor(turn) % count, 5);
    const tiles: V[] = [[214, 220, 236], [236, 120, 200], [120, 200, 240], [250, 214, 120], [170, 130, 235]];
    const tile = blend([200, 206, 222], tiles[Math.floor(pick * 5)], 0.75);
    const lit: V = [tile[0] * (0.62 + hash(row, Math.floor(turn), 9) * 0.5), tile[1] * (0.62 + hash(row, Math.floor(turn), 9) * 0.5), tile[2] * (0.62 + hash(row, Math.floor(turn), 9) * 0.5)];
    return blend(lit, [40, 34, 58], smooth(0.1, 0.03, Math.min(a, 1 - a, b, 1 - b)));
  } },
  gold: { finish: 'metal', pose: [0.2, 0.36], grain: 0.05, size: 60, skin: (p) => {
    let color = blend([255, 184, 30], [255, 214, 80], fbm(p[0] * 2, p[1] * 2, p[2] * 2));
    let first = 0, second = 0;
    for (const { at, across, up } of STARS) {
      const near = dot(p, at);
      if (near > first) [second, first] = [first, near];
      else second = Math.max(second, near);
      if (near < 0.8) continue;
      const u = dot(p, across), v = dot(p, up);
      // Fold the five points onto one, then measure from its straight side.
      const turn = ((((Math.atan2(u, v) / (Math.PI * 2)) * 5) % 1) + 1) % 1;
      const angle = (Math.min(turn, 1 - turn) * Math.PI * 2) / 5;
      const far = Math.hypot(u, v);
      const edge = (far * Math.cos(angle) - STAR_TIP) * STAR_SIDE[0] + far * Math.sin(angle) * STAR_SIDE[1];
      color = blend(color, [255, 240, 176], smooth(0.004, -0.02, edge));
      color = blend(color, [104, 58, 6], smooth(0.024, 0.008, Math.abs(edge)) * 0.9);
    }
    // Fine lines where the twelve plates meet.
    return blend(color, [104, 58, 6], smooth(0.02, 0.006, first - second) * 0.85);
  } },
};

const LIGHT = norm([-0.5, 0.72, 0.62]);
const HALF = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const SHINE: Record<Finish, { strength: number; tight: number }> = {
  fuzz: { strength: 0.05, tight: 6 }, rubber: { strength: 0.42, tight: 22 }, gloss: { strength: 1.1, tight: 110 }, metal: { strength: 1.2, tight: 46 },
};

function eachPixel(paint: (x: number, y: number, z: number, d: number) => [number, number, number, number]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ART_SIZE;
  const c = canvas.getContext('2d')!;
  const image = c.createImageData(ART_SIZE, ART_SIZE);
  const r = ART_SIZE / 2 - 1;
  for (let py = 0; py < ART_SIZE; py++) {
    for (let px = 0; px < ART_SIZE; px++) {
      const x = (px + 0.5 - ART_SIZE / 2) / r;
      const y = -(py + 0.5 - ART_SIZE / 2) / r;
      const d = Math.hypot(x, y);
      if (d > 1 + 1 / r) continue;
      const [red, green, blue, alpha] = paint(x, y, Math.sqrt(Math.max(0, 1 - d * d)), d);
      image.data.set([red, green, blue, alpha * 255 * clamp((1 - d) * r + 0.5)], (py * ART_SIZE + px) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  return canvas;
}

function paintSkin(id: BallId): HTMLCanvasElement {
  const { pose: [turn, tip], grain, size, skin } = PAINT[id];
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
  return eachPixel((x, y, z) => {
    const y1 = y * cp + z * sp;
    const p: V = [x * ct + y1 * st, y1 * ct - x * st, z * cp - y * sp];
    const rough = 1 + (noise(p[0] * size, p[1] * size, p[2] * size) - 0.5) * grain;
    const [r, g, b] = skin(p);
    return [r * rough, g * rough, b * rough, 1];
  });
}

/** How much of the skin shows, and what light lies on top, folded into one see-through picture. */
function paintLight(finish: Finish): HTMLCanvasElement {
  const { strength, tight } = SHINE[finish];
  return eachPixel((x, y, z, d) => {
    const n: V = [x, y, z];
    let keep = 0.14 + clamp(dot(n, LIGHT) * 0.84 + 0.22) * 0.9;
    let glow = Math.pow(clamp(dot(n, HALF)), tight) * strength + Math.pow(1 - z, 4) * 0.1;
    if (finish === 'gloss') glow += smooth(0.5, 0.95, y + 0.12 * x) * smooth(1, 0.86, d) * 0.2;
    if (finish === 'metal') {
      // Polished metal mirrors a bright sky, a dark horizon and light coming up from the ground.
      const up = y + 0.1 * Math.sin(x * 4);
      keep = 0.68 + 0.4 * smooth(0, 0.5, up) + 0.22 * smooth(-0.3, -0.7, up) - 0.2 * smooth(0.16, 0, Math.abs(up + 0.22)) - 0.3 * smooth(0.7, 1, d);
      glow += smooth(0.55, 0.85, up) * smooth(0.99, 0.85, d) * 0.3;
    }
    const ink = smooth(0.95, 0.985, d);
    keep = clamp(keep) * (1 - ink);
    glow = clamp(glow) * (1 - ink);
    const alpha = Math.max(1 - keep, glow, 0.004);
    const v = (glow * 255) / alpha;
    return [v, v * 0.98, v * 0.94, alpha];
  });
}

const skins = new Map<BallId, HTMLCanvasElement>();
const lights = new Map<Finish, HTMLCanvasElement>();

export function ballSkin(id: BallId): HTMLCanvasElement {
  if (!skins.has(id)) skins.set(id, paintSkin(id));
  return skins.get(id)!;
}

export function ballLight(id: BallId): HTMLCanvasElement {
  const { finish } = PAINT[id];
  if (!lights.has(finish)) lights.set(finish, paintLight(finish));
  return lights.get(finish)!;
}
