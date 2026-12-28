/** Makes QR codes for short links: bytes, medium error correction, versions 1 to 6. */

/** For each version: error correction bytes in a block, then the data bytes of each block. */
const BLOCKS: [ecc: number, data: number[]][] = [
  [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]],
];

/** Rows of dark (true) and light squares, without the empty edge a code needs around it. */
export function qrCode(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const version = BLOCKS.findIndex(([, data]) => bytes.length + 2 <= sum(data)) + 1;
  if (!version) throw new Error('Too long for a QR code');
  const grid = new Grid(version);
  grid.fill(withCorrection(version, bytes));
  return grid.masked();
}

/** The code as a picture for the page, with its empty edge. */
export function qrSvg(text: string): string {
  const rows = qrCode(text);
  const size = rows.length + 8;
  const path = rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${path}"/></svg>`;
}

function withCorrection(version: number, bytes: number[]): number[] {
  const [ecc, sizes] = BLOCKS[version - 1];
  const total = sum(sizes);
  // Byte mode (0100), the length, the bytes, then 0000. This shifts everything by half a byte.
  const half = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
  const data = Array.from({ length: half.length / 2 }, (_, i) => (half[i * 2] << 4) | half[i * 2 + 1]);
  for (let i = 0; data.length < total; i++) data.push(i % 2 ? 0x11 : 0xec);
  let from = 0;
  const blocks = sizes.map((n) => data.slice(from, (from += n)));
  const checks = blocks.map((block) => correction(block, ecc));
  const mix = (lists: number[][]) => Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
  return [...mix(blocks), ...mix(checks)];
}

/** Reed-Solomon error correction bytes. */
export function correction(data: number[], count: number): number[] {
  let factor = [1];
  for (let i = 0, root = 1; i < count; i++, root = times(root, 2)) {
    factor = [...factor, 0].map((c, k) => c ^ (k ? times(factor[k - 1], root) : 0));
  }
  const rest = [...data, ...Array<number>(count).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    factor.forEach((c, k) => (rest[i + k] ^= times(c, lead)));
  }
  return rest.slice(data.length);
}

/** Multiplies in the field QR codes use. */
function times(a: number, b: number): number {
  let out = 0;
  for (; b; b >>= 1, a = (a << 1) ^ (a & 128 ? 0x11d : 0)) if (b & 1) out ^= a;
  return out;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class Grid {
  private readonly size: number;
  private readonly dark: boolean[][];
  /** Squares with a fixed meaning, which hold no data. */
  private readonly fixed: boolean[][];

  constructor(version: number) {
    this.size = 17 + version * 4;
    const { size } = this;
    this.dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
    this.fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
    for (let i = 0; i < size; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) this.rings(cx, cy, 4, [0, 1, 3]);
    if (version > 1) this.rings(size - 7, size - 7, 2, [0, 2]);
    this.format(0);
  }

  /** Two columns at a time from the right, up and then down. */
  fill(bytes: number[]): void {
    const { size } = this;
    let bit = 0;
    for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right--;
      for (let i = 0; i < size; i++) {
        const y = up ? size - 1 - i : i;
        for (const x of [right, right - 1]) {
          if (this.fixed[y][x]) continue;
          this.dark[y][x] = (((bytes[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) === 1;
          bit++;
        }
      }
    }
  }

  /** Flips squares in the pattern that leaves a code easiest to read. */
  masked(): boolean[][] {
    let best: boolean[][] = [];
    let least = Infinity;
    MASKS.forEach((flip, mask) => {
      this.format(mask);
      const rows = this.dark.map((row, y) => row.map((dark, x) => (this.fixed[y][x] ? dark : dark !== flip(x, y))));
      const bad = penalty(rows);
      if (bad < least) [best, least] = [rows, bad];
    });
    return best;
  }

  private set(x: number, y: number, dark: boolean): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.dark[y][x] = dark;
    this.fixed[y][x] = true;
  }

  private rings(cx: number, cy: number, reach: number, dark: number[]): void {
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) this.set(cx + dx, cy + dy, dark.includes(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  }

  /** Says which mask was used, twice. The two bits for medium correction are 00. */
  private format(mask: number): void {
    let rest = mask << 10;
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    const on = (i: number) => ((bits >> i) & 1) === 1;
    const { size } = this;
    for (let i = 0; i < 8; i++) this.set(8, i < 6 ? i : i + 1, on(i));
    this.set(7, 8, on(8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, on(i));
    for (let i = 0; i < 8; i++) this.set(size - 1 - i, 8, on(i));
    for (let i = 8; i < 15; i++) this.set(8, size - 15 + i, on(i));
    this.set(8, size - 8, true);
  }
}

/** How hard a code is to read: long lines, blocks, shapes like a corner, and too much of one color. */
function penalty(rows: boolean[][]): number {
  const size = rows.length;
  const columns = rows.map((_, x) => rows.map((row) => row[x]));
  let bad = 0;
  for (const line of [...rows, ...columns]) {
    const text = line.map(Number).join('');
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) bad += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) if (['10111010000', '00001011101'].includes(text.slice(i, i + 11))) bad += 40;
  }
  for (let y = 1; y < size; y++) {
    for (let x = 1; x < size; x++) if (rows[y][x] === rows[y - 1][x] && rows[y][x] === rows[y][x - 1] && rows[y][x] === rows[y - 1][x - 1]) bad += 3;
  }
  const share = (rows.flat().filter(Boolean).length * 100) / (size * size);
  return bad + Math.floor(Math.abs(share - 50) / 5) * 10;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
