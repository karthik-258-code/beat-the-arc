import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PLACES } from '../../src/theme/places';

test('every stage has a file that plays all levels on it', () => {
  const files = readdirSync(new URL('.', import.meta.url));
  for (const { id } of PLACES) expect(files).toContain(`${id}.test.ts`);
});
