import { expect, test } from 'vitest';
import { ACTIONS, Controls, keyLabel, LAYOUTS } from '../src/controls/Controls';

function memory(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test('starts with A and D to jump and 1 to 5 for powers', () => {
  const c = new Controls(memory());
  expect(c.actionFor('KeyA')).toBe('left');
  expect(c.actionFor('KeyD')).toBe('right');
  expect(c.actionFor('Digit1')).toBe('powerball');
  expect(c.actionFor('Numpad5')).toBe('superSpeed');
  expect(c.actionFor('KeyM')).toBe('sound');
  expect(c.actionFor('KeyQ')).toBeNull();
});

test('arrow keys and Esc always work, unless an arrow is given another job', () => {
  const c = new Controls(memory());
  c.set('left', 'KeyJ');
  c.set('cancel', 'KeyX');
  expect(c.actionFor('ArrowLeft')).toBe('left');
  expect(c.actionFor('Escape')).toBe('cancel');
  c.set('rewind', 'ArrowLeft');
  expect(c.actionFor('ArrowLeft')).toBe('rewind');
});

test('a changed key is remembered, and the old key stops working', () => {
  const store = memory();
  new Controls(store).set('rewind', 'KeyR');
  const again = new Controls(store);
  expect(again.actionFor('KeyR')).toBe('rewind');
  expect(again.actionFor('Digit3')).toBeNull();
  again.reset();
  expect(new Controls(store).actionFor('Digit3')).toBe('rewind');
});

test('taking a key in use swaps the two, so no key does two things', () => {
  const c = new Controls(memory());
  expect(c.set('left', 'KeyD')).toBe('swapped');
  expect(c.actionFor('KeyD')).toBe('left');
  expect(c.actionFor('KeyA')).toBe('right');
  expect(new Set(ACTIONS.map((a) => c.label(a))).size).toBe(ACTIONS.length);
});

test('Esc only ever cancels', () => {
  const c = new Controls(memory());
  expect(c.set('left', 'Escape')).toBe('refused');
  // Swapping would hand Esc to the left jump.
  expect(c.set('cancel', 'KeyA')).toBe('refused');
  expect(c.actionFor('KeyA')).toBe('left');
});

test('keys the browser or computer needs are refused', () => {
  const c = new Controls(memory());
  for (const code of ['Tab', 'F5', 'ControlLeft', 'MetaLeft', 'AltLeft']) expect(c.set('left', code)).toBe('refused');
  expect(c.label('left')).toBe('A');
});

test('saved keys that are broken fall back to the starting keys', () => {
  for (const saved of ['nope', 'null', '{"left":"KeyA"}', JSON.stringify(Object.fromEntries(ACTIONS.map((a) => [a, 'KeyA'])))]) {
    expect(new Controls(memory({ 'ball-game.keys.v1': saved })).actionFor('KeyD')).toBe('right');
  }
});

test('works when storage is blocked', () => {
  const blocked = () => { throw new Error('blocked'); };
  const c = new Controls({ getItem: blocked, setItem: blocked, removeItem: blocked });
  c.set('left', 'KeyJ');
  expect(c.actionFor('KeyJ')).toBe('left');
});

test('keys have short names', () => {
  expect(['KeyA', 'Digit1', 'Space', 'ArrowLeft', 'Escape'].map(keyLabel)).toEqual(['A', '1', 'Space', '←', 'Esc']);
});

test('a whole set of keys can be chosen, kept and changed further', () => {
  const store = memory();
  const c = new Controls(store);
  expect(c.layout).toBe('numbers');
  c.use('wasd');
  expect(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'KeyC', 'KeyX', 'Escape'].map((k) => c.actionFor(k)))
    .toEqual(['left', 'right', 'double', 'superBounce', 'rewind', 'powerball', 'superSpeed', 'cancel', 'cancel']);
  expect(new Controls(store).layout).toBe('wasd');
  c.set('rewind', 'KeyR');
  expect(c.layout).toBeNull();
});

test('every set gives each action its own key', () => {
  for (const { id, keys } of LAYOUTS) {
    expect(new Set(Object.values(keys)).size, id).toBe(ACTIONS.length);
    const store = memory();
    new Controls(store).use(id);
    expect(new Controls(store).layout).toBe(id);
  }
});
