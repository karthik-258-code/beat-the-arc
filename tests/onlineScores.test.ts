import { expect, test } from 'vitest';
import { OnlineScores } from '../src/online/OnlineScores';
import type { StoreLike } from '../src/sim/leaderboard';

const memory = (): StoreLike => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const run = (score: number) => ({ name: 'Ann', score, jumps: 5, seconds: 20.016 });

/** A stand-in for the database. `answer` gives its reply, or throws when there is no internet. */
function server(answer: (name: string, body: Record<string, unknown>) => unknown) {
  const calls: Record<string, unknown>[] = [];
  const request = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push(body);
    const reply = answer(url.split('/').pop()!, body);
    return reply instanceof Response ? reply : Response.json(reply);
  }) as unknown as typeof fetch;
  return { calls, request };
}
const noInternet = () => {
  throw new TypeError('Failed to fetch');
};

test('a run is saved with its place, counting levels from 1', async () => {
  const { calls, request } = server(() => 3);
  expect(await new OnlineScores(memory(), request).save(9, 'hard', run(500))).toBe(3);
  expect(calls[0]).toMatchObject({ p_name: 'Ann', p_level: 10, p_difficulty: 'hard', p_score: 500, p_jumps: 5, p_seconds: 20.02 });
});

test('runs without internet wait on the device and go out later, in order', async () => {
  const store = memory();
  const away = new OnlineScores(store, server(noInternet).request);
  expect(await away.save(0, 'easy', run(100))).toBe('offline');
  expect(await away.save(0, 'easy', run(200))).toBe('offline');
  const { calls, request } = server(() => 1);
  const back = new OnlineScores(store, request);
  await back.send();
  await back.send();
  expect(calls.map((c) => c.p_score)).toEqual([100, 200]);
});

test('a run the database refuses does not hold up the next', async () => {
  const { request } = server((_, body) => (body.p_score === 9999 ? new Response('{}', { status: 400 }) : 1));
  const online = new OnlineScores(memory(), request);
  expect(await online.save(0, 'easy', run(9999))).toBe('refused');
  expect(await online.save(0, 'easy', run(100))).toBe(1);
});

test('a busy server is tried again later', async () => {
  let busy = true;
  const { calls, request } = server(() => (busy ? new Response('', { status: 503 }) : 1));
  const online = new OnlineScores(memory(), request);
  expect(await online.save(0, 'easy', run(100))).toBe('offline');
  busy = false;
  await online.send();
  expect(calls).toHaveLength(2);
});

test('two runs finished at once both get their own answer', async () => {
  const { request } = server((_, body) => body.p_score as number / 100);
  const online = new OnlineScores(memory(), request);
  expect(await Promise.all([online.save(0, 'easy', run(100)), online.save(0, 'easy', run(200)), online.save(0, 'easy', run(300))])).toEqual([1, 2, 3]);
});

test('signing in: every answer, or no internet, always with the same secret', async () => {
  const store = memory();
  const { calls, request } = server((_, body) => (body.p_name === 'Ann' ? (body.p_code === '0503' ? 'ok' : 'wrong') : body.p_name === 'Bob' ? 'new' : '?'));
  expect(await new OnlineScores(store, request).signIn('Ann', '0503')).toBe('ok');
  expect(await new OnlineScores(store, request).signIn('Ann', '0504')).toBe('wrong');
  expect(await new OnlineScores(store, request).signIn('Bob', '0503')).toBe('new');
  // An answer this version does not know must not lock anyone out.
  expect(await new OnlineScores(store, request).signIn('Cat', '0503')).toBe('offline');
  expect(await new OnlineScores(store, server(noInternet).request).signIn('Ann', '0503')).toBe('offline');
  expect(calls[0].p_secret).toMatch(/^[0-9a-f]{32}$/);
  expect(calls[1].p_secret).toBe(calls[0].p_secret);
  expect(await new OnlineScores(store, server(() => 0).request).save(0, 'easy', run(100))).toBe('taken');
});

test('the board is sorted into difficulties, with names made safe', async () => {
  const { request } = server(() => [{ difficulty: 'hard', name: '<b>Ann', score: 500, jumps: 4, seconds: 12.5 }]);
  expect(await new OnlineScores(memory(), request).top(0)).toEqual({ easy: [], medium: [], hard: [{ name: 'bAnn', score: 500, jumps: 4, seconds: 12.5 }] });
  expect(await new OnlineScores(memory(), server(noInternet).request).top(0)).toBeNull();
});
