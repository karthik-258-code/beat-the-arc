import { expect, test } from 'vitest';
import { cleanName } from '../src/sim/names';
import { Leaderboard, type StoreLike } from '../src/sim/leaderboard';

const memory = (): StoreLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const entry = (name: string, score: number, jumps = 5, seconds = 60) => ({ name, score, jumps, seconds });

test('best score first, then fewer jumps, then faster time', () => {
  const b = new Leaderboard(memory());
  b.add(0, 'easy', entry('AAA', 500, 9, 10));
  b.add(0, 'easy', entry('BBB', 900));
  b.add(0, 'easy', entry('CCC', 500, 4, 80));
  b.add(0, 'easy', entry('DDD', 500, 4, 70));
  expect(b.top(0, 'easy').map((e) => e.name)).toEqual(['BBB', 'DDD', 'CCC', 'AAA']);
});

test('each level and difficulty has its own board, kept after a reload', () => {
  const store = memory();
  new Leaderboard(store).add(0, 'hard', entry('ZED', 100));
  const again = new Leaderboard(store);
  expect(again.top(0, 'hard')).toHaveLength(1);
  expect(again.top(0, 'easy')).toEqual([]);
  expect(again.top(1, 'hard')).toEqual([]);
});

test('shows ten, and says which place a score would take', () => {
  const b = new Leaderboard(memory());
  for (let i = 1; i <= 12; i++) b.add(0, 'easy', entry('AAA', i * 100));
  expect(b.top(0, 'easy')).toHaveLength(10);
  expect(b.rank(0, 'easy', entry('', 1250))).toBe(1);
  expect(b.rank(0, 'easy', entry('', 1150))).toBe(2);
  expect(b.rank(0, 'easy', entry('', 50))).toBeNull();
  expect(b.rank(0, 'easy', entry('', 0))).toBeNull();
});

test('reset clears every board', () => {
  const b = new Leaderboard(memory());
  b.add(0, 'easy', entry('AAA', 100));
  b.reset();
  expect(b.top(0, 'easy')).toEqual([]);
});

test('damaged or blocked storage does not break the game', () => {
  const broken = memory();
  broken.data.set('ball-game.scores.v2', '{oops');
  expect(new Leaderboard(broken).top(0, 'easy')).toEqual([]);
  broken.data.set('ball-game.scores.v2', '{"1-easy":[{"initials":"<b>","score":"x"}],"1-hard":5,"<i>":[]}');
  expect(new Leaderboard(broken).top(0, 'easy')).toEqual([]);
  const blocked: StoreLike = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); },
  };
  const b = new Leaderboard(blocked);
  b.add(0, 'easy', entry('AAA', 100));
  expect(b.top(0, 'easy')).toHaveLength(1);
});

test('level 10 is kept after a reload', () => {
  const store = memory();
  new Leaderboard(store).add(9, 'easy', entry('Zoë', 100));
  expect(new Leaderboard(store).top(9, 'easy')).toHaveLength(1);
});

test('scores from before usernames keep their initials', () => {
  const store = memory();
  store.data.set('ball-game.scores.v2', '{"1-easy":[{"initials":"ABC","score":500,"jumps":5,"seconds":20}]}');
  expect(new Leaderboard(store).top(0, 'easy')[0].name).toBe('ABC');
});

test('a name cannot carry code into the page', () => {
  expect(cleanName('<b>"&\'x')).toBe('bx');
});
