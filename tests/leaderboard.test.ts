import { expect, test } from 'vitest';
import { cleanInitials, Leaderboard, type StoreLike } from '../src/sim/leaderboard';

const memory = (): StoreLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const entry = (initials: string, score: number, jumps = 5, seconds = 60) => ({ initials, score, jumps, seconds });

test('best score first, then fewer jumps, then faster time', () => {
  const b = new Leaderboard(memory());
  b.add('easy', entry('AAA', 500, 9, 10));
  b.add('easy', entry('BBB', 900));
  b.add('easy', entry('CCC', 500, 4, 80));
  b.add('easy', entry('DDD', 500, 4, 70));
  expect(b.top('easy').map((e) => e.initials)).toEqual(['BBB', 'DDD', 'CCC', 'AAA']);
});

test('each difficulty has its own board, kept after a reload', () => {
  const store = memory();
  new Leaderboard(store).add('hard', entry('ZED', 100));
  const again = new Leaderboard(store);
  expect(again.top('hard')).toHaveLength(1);
  expect(again.top('easy')).toEqual([]);
});

test('shows ten, and says which place a score would take', () => {
  const b = new Leaderboard(memory());
  for (let i = 1; i <= 12; i++) b.add('easy', entry('AAA', i * 100));
  expect(b.top('easy')).toHaveLength(10);
  expect(b.rank('easy', entry('', 1250))).toBe(1);
  expect(b.rank('easy', entry('', 1150))).toBe(2);
  expect(b.rank('easy', entry('', 50))).toBeNull();
  expect(b.rank('easy', entry('', 0))).toBeNull();
});

test('reset clears every board', () => {
  const b = new Leaderboard(memory());
  b.add('easy', entry('AAA', 100));
  b.reset();
  expect(b.top('easy')).toEqual([]);
});

test('damaged or blocked storage does not break the game', () => {
  const broken = memory();
  broken.data.set('ball-game.scores.v1', '{oops');
  expect(new Leaderboard(broken).top('easy')).toEqual([]);
  broken.data.set('ball-game.scores.v1', '{"easy":[{"initials":"<b>","score":"x"}],"hard":5}');
  expect(new Leaderboard(broken).top('easy')).toEqual([]);
  const blocked: StoreLike = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); },
  };
  const b = new Leaderboard(blocked);
  b.add('easy', entry('AAA', 100));
  expect(b.top('easy')).toHaveLength(1);
});

test('initials are three plain letters or digits', () => {
  expect(cleanInitials('a b<c>d')).toBe('ABC');
  expect(cleanInitials('é1')).toBe('1');
});
