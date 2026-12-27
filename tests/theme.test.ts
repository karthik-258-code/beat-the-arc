import { expect, test } from 'vitest';
import { BALLS } from '../src/theme/balls';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test('button text is readable in every ball color', () => {
  for (const ball of BALLS) {
    const [hi, lo] = [luminance(ball.main), luminance(ball.ink)].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05), ball.name).toBeGreaterThanOrEqual(4.5);
  }
});
