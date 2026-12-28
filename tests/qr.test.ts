import { expect, test } from 'vitest';
import { correction, qrCode } from '../src/booth/qr';

test('error correction matches the worked example for HELLO WORLD', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  expect(correction(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

/** Reads a code back, one step at a time as the standard describes it, sharing nothing with the code that makes it. */
function read(rows: boolean[][]): string {
  const n = rows.length;
  const version = (n - 17) / 4;
  const bit = (x: number, y: number) => (rows[y][x] ? 1 : 0);
  // The first five bits of the format, along row 8 from the left, less the fixed pattern 10101.
  const format = [0, 1, 2, 3, 4].map((x) => bit(x, 8)).reduce<number>((a, b) => a * 2 + b, 0) ^ 0b10101;
  expect(format >> 3, 'medium correction').toBe(0);
  const mask = format & 7;
  const flips = (i: number, j: number) => [
    (i + j) % 2, i % 2, j % 3, (i + j) % 3, (Math.trunc(i / 2) + Math.trunc(j / 3)) % 2,
    ((i * j) % 2) + ((i * j) % 3), (((i * j) % 2) + ((i * j) % 3)) % 2, (((i + j) % 2) + ((i * j) % 3)) % 2,
  ][mask] === 0;
  const isData = (x: number, y: number) => {
    if (x === 6 || y === 6) return false;
    if ((x < 9 && y < 9) || (x < 9 && y >= n - 8) || (x >= n - 8 && y < 9)) return false;
    return !(version > 1 && x >= n - 9 && x <= n - 5 && y >= n - 9 && y <= n - 5);
  };
  const bits: number[] = [];
  let y = n - 1;
  let way = -1;
  for (const pair of Array.from({ length: (n - 1) / 2 }, (_, k) => n - 1 - k * 2).map((x) => (x <= 6 ? x - 1 : x))) {
    for (; y >= 0 && y < n; y += way) {
      for (const x of [pair, pair - 1]) if (isData(x, y)) bits.push(bit(x, y) ^ (flips(y, x) ? 1 : 0));
    }
    way = -way;
    y += way;
  }
  const words = Array.from({ length: bits.length >> 3 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0));
  const blocks = [1, 1, 1, 2, 2, 4][version - 1];
  const each = [16, 28, 44, 32, 43, 27][version - 1];
  const data = Array.from({ length: blocks }, (_, b) => Array.from({ length: each }, (_, i) => words[i * blocks + b])).flat();
  const nibbles = data.flatMap((w) => [w >> 4, w & 15]);
  expect(nibbles[0], 'byte mode').toBe(4);
  const length = nibbles[1] * 16 + nibbles[2];
  const out = Array.from({ length }, (_, i) => nibbles[3 + i * 2] * 16 + nibbles[4 + i * 2]);
  return new TextDecoder().decode(new Uint8Array(out));
}

test.each([
  'hi', 'http://10.0.0.5/?play=BCDF', 'http://192.168.100.200:8080/?play=BCDF', 'https://beat-the-arc.onrender.com/?play=WXYZ',
  'x'.repeat(84), 'y'.repeat(106),
])('a code can be read back: %s', (text) => {
  expect(read(qrCode(text))).toBe(text);
});

test('the corners, the timing lines and the fixed square are where a reader looks', () => {
  const rows = qrCode('https://beat-the-arc.onrender.com/?play=WXYZ');
  const n = rows.length;
  const corner = (x: number, y: number) => rows.slice(y, y + 7).map((r) => r.slice(x, x + 7).map(Number).join('')).join(' ');
  const wanted = '1111111 1000001 1011101 1011101 1011101 1000001 1111111';
  expect([corner(0, 0), corner(n - 7, 0), corner(0, n - 7)]).toEqual([wanted, wanted, wanted]);
  expect(rows[6].slice(8, n - 8).map(Number).join('')).toMatch(/^(10)+1$/);
  expect(rows[n - 8][8]).toBe(true);
});

test('text that is too long is refused', () => {
  expect(() => qrCode('z'.repeat(107))).toThrow('Too long');
});
