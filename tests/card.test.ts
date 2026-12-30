import { expect, test } from 'vitest';
import { qrCode } from '../src/booth/qr';
import { cardLink, cardTitle, MAX_LINK, readCard, type Card } from '../src/card/card';

const SITE = 'https://beat-the-arc.onrender.com';
const card: Card = {
  name: 'Sky Walker', ball: 'gold', place: 'lava', level: 3, difficulty: 'hard', score: 1325, coins: 14, jumps: 3, seconds: 23.4, perfect: 5, combo: 3, race: 0, knowledge: 82,
  distance: 17, arc: Array.from({ length: 90 }, (_, i) => ({ x: 4 + i * 0.2, y: 8 - ((i - 45) / 20) ** 2 })),
};
const codeOf = (link: string) => link.split('#')[1];

test('a card survives the trip through its link', () => {
  const link = cardLink(card, SITE);
  expect(link.startsWith(`${SITE}/?c#`)).toBe(true);
  const { arc, ...rest } = readCard(codeOf(link))!;
  const { arc: _, ...expected } = card;
  expect(rest).toEqual(expected);
  expect(arc.length).toBeGreaterThan(9);
  // The shape is kept: it starts at the left, ends at the right and is highest in the middle.
  expect(arc[0].x).toBe(0);
  expect(arc.at(-1)!.x).toBe(63);
  expect(Math.max(...arc.map((p) => p.y))).toBe(arc[Math.floor(arc.length / 2)].y);
});

test('knowledge survives the trip through a link', () => {
  for (const knowledge of [null, 0, 100]) {
    expect(readCard(codeOf(cardLink({ ...card, knowledge }, SITE)))!.knowledge).toBe(knowledge);
  }
});

test('a version 1 card opens without knowledge', () => {
  const oldCard = readCard('BMFDCUtOADDqFDARFAAQYggvY_AU2t5IFdhbGtlcg');
  expect(oldCard).toMatchObject({ name: 'Sky Walker', ball: 'gold', place: 'lava', score: 1325, knowledge: null });
  expect(oldCard!.arc).toHaveLength(5);
});

test('every name fits in a code, also in other scripts', () => {
  for (const name of ['', 'A', 'அஆஇஈஉஊஎஏஐஒ', '日本語日本語日本語日', '𝒜𝒜𝒜𝒜𝒜𝒜𝒜𝒜𝒜𝒜']) {
    const link = cardLink({ ...card, name }, SITE);
    expect(link.length).toBeLessThanOrEqual(MAX_LINK);
    expect(() => qrCode(link)).not.toThrow();
    const read = readCard(codeOf(link))!;
    expect(name.startsWith(read.name)).toBe(true);
    expect(read.arc.length).toBeGreaterThanOrEqual(4);
  }
  expect(readCard(codeOf(cardLink({ ...card, name: 'அஆஇஈஉஊஎஏஐஒ' }, SITE)))!.name).toBe('அஆஇஈஉஊஎஏஐஒ');
});

test('a run without a jump path still makes a card', () => {
  expect(readCard(codeOf(cardLink({ ...card, arc: [] }, SITE)))!.arc).toEqual([]);
});

test('broken or made up links are refused, and names are cleaned', () => {
  const good = codeOf(cardLink(card, SITE));
  for (const bad of ['', 'hello', good.slice(0, 20), `D${good.slice(1)}`, `B_${good.slice(2)}`, `${good}<b>`]) expect(readCard(bad)).toBeNull();
  expect(readCard(`${good.slice(0, 17)}Bm${good.slice(19)}`)).toBeNull();
  const evil = codeOf(cardLink({ ...card, name: '<img x>' }, SITE));
  expect(readCard(evil)!.name).toBe('img x');
});

test('titles fit what the player did', () => {
  expect(cardTitle({ ...card, race: 1 })).toBe('Race winner');
  expect(cardTitle({ ...card, combo: 5 })).toBe('Certified ball knower');
  expect(cardTitle(card)).toBe('Sharp shooter');
  expect(cardTitle({ ...card, combo: 0 })).toBe('Long jumper');
  expect(cardTitle({ ...card, combo: 0, jumps: 9 })).toBe('Coin hunter');
  expect(cardTitle({ ...card, combo: 0, jumps: 9, coins: 2 })).toBe('Star catcher');
});
