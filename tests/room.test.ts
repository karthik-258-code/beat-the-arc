import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { cleanName } from '../src/sim/names';
import { cleanCode, CODE_LETTERS, MAX_PLAYERS, POWER_IDS, type ClientMessage, type ServerMessage, type Snapshot } from '../src/party/protocol';
import { addParty } from '../src/server/party';
import { BETWEEN_RACES, MAX_LINE, Room, WAIT } from '../src/server/Room';

const look = { name: 'Ana', ball: 'red', power: 'double' } as const;
const setup = { mode: 'together', level: 0, place: 'grass' } as const;

function room(n = 2, mode: 'together' | 'turns' = 'together') {
  const r = new Room('BCDF', { ...setup, mode });
  const inbox: ServerMessage[][] = [];
  for (let i = 0; i < n; i++) {
    const mail: ServerMessage[] = [];
    inbox.push(mail);
    r.join({ ...look, name: `P${i + 1}` }, (m) => mail.push(m));
  }
  const go = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) r.step(); };
  const snap = (i = 0) => inbox[i].findLast((m) => m.t === 'snap') as Snapshot;
  return { r, inbox, go, snap };
}

test('only the host starts a level, and everyone gets the same picture of it', () => {
  const { r, inbox, go, snap } = room();
  r.handle(2, { t: 'start' });
  expect(r.playing).toBe(false);
  r.handle(1, { t: 'start' });
  expect(r.playing).toBe(true);
  go(0.5);
  r.handle(2, { t: 'jump', angle: 45, dir: 1 });
  go(0.5);
  expect(snap(0)).toEqual(snap(1));
  expect(snap().balls.map((b) => b.jumps)).toEqual([0, 1]);
  expect(inbox[0].some((m) => m.t === 'begin')).toBe(true);
});

test('blocks are sent first, then only when they move', () => {
  const { r, inbox, go } = room();
  r.handle(1, { t: 'start' });
  go(1);
  const snaps = inbox[0].filter((m) => m.t === 'snap');
  expect(snaps[0].blocks!.length).toBeGreaterThan(0);
  expect(snaps.at(-1)!.blocks).toBeUndefined();
});

test('nonsense from a device changes nothing', () => {
  const { r, go, snap } = room();
  r.handle(1, { t: 'start' });
  go(0.5);
  const bad = [
    { t: 'jump', angle: NaN, dir: 1 }, { t: 'jump', angle: '45' }, { t: 'power', id: 'constructor' }, { t: 'emoji', n: 99 }, { t: 'emoji', n: 'x' }, { t: 'nope' },
  ] as unknown as ClientMessage[];
  for (const message of bad) r.handle(1, message);
  go(0.5);
  expect(snap().balls[0].jumps).toBe(0);
  const odd = new Room('BCDF', { mode: 'x', level: 7.5, place: '../x' } as never);
  const mail: ServerMessage[] = [];
  odd.join({ name: '<img src=x>', ball: 'nope', power: 'nope' } as never, (m) => mail.push(m));
  expect(mail[0]).toMatchObject({ room: { mode: 'together', level: 0, place: 'grass', members: [{ name: 'img srcx', ball: 'red' }] } });
});

test('emojis reach everyone, but not in a flood', () => {
  const { r, inbox } = room();
  for (let i = 0; i < 5; i++) r.handle(1, { t: 'emoji', n: 2 });
  expect(inbox[1].filter((m) => m.t === 'emoji')).toEqual([{ t: 'emoji', id: 1, n: 2 }]);
});

test('someone who joins during a level waits for the next one', () => {
  const { r, inbox, go, snap } = room();
  r.handle(1, { t: 'start' });
  r.join({ ...look, name: 'Late' }, () => {});
  go(0.1);
  expect(snap().balls.length).toBe(2);
  expect(inbox[0].findLast((m) => m.t === 'room')).toMatchObject({ room: { playing: [1, 2] } });
  expect(inbox[0].findLast((m) => m.t === 'room')!.room.members.length).toBe(3);
});

test('when the host leaves, the next player is the host and the level goes on', () => {
  const { r, inbox, go, snap } = room(3);
  r.handle(1, { t: 'start' });
  go(0.2);
  r.leave(1);
  go(0.2);
  expect(inbox[1].findLast((m) => m.t === 'room')).toMatchObject({ room: { host: 2 } });
  expect(snap(1).balls.map((b) => b.id)).toEqual([2, 3]);
});

test('a room holds only so many', () => {
  const { r } = room(MAX_PLAYERS);
  expect(r.join(look, () => {})).toBeNull();
});

test('a level ends with results, and the host can start again', () => {
  const { r, inbox, go } = room();
  r.handle(1, { t: 'start' });
  go(61);
  expect(inbox[0].findLast((m) => m.t === 'over')).toMatchObject({ results: [{ won: false }, { won: false }] });
  expect(r.playing).toBe(false);
  r.handle(1, { t: 'start' });
  expect(r.playing).toBe(true);
});

test('names and codes are cleaned', () => {
  expect(cleanName('  Zoë <b>99</b> long name')).toBe('Zoë b99b l');
  expect(cleanName('கார்த்திக்')).toBe('கார்த்திக்'.normalize('NFC'));
  expect(cleanCode('bc-df gh')).toBe('BCDF');
});

let stop: (() => void) | null = null;
let server: Server | null = null;
afterEach(() => {
  stop?.();
  server?.close();
  stop = server = null;
});

test('two devices meet over the network', async () => {
  server = createServer();
  stop = addParty(server);
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/party`;
  const device = async () => {
    const ws = new WebSocket(url);
    const mail: ServerMessage[] = [];
    ws.on('message', (data) => mail.push(JSON.parse(String(data))));
    await new Promise((done) => ws.on('open', done));
    const say = (m: unknown) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    const wait = async <T extends ServerMessage['t']>(t: T, ok: (m: Extract<ServerMessage, { t: T }>) => boolean = () => true) => {
      for (let i = 0; i < 300; i++) {
        const found = mail.find((m) => m.t === t && ok(m as never));
        if (found) return found as Extract<ServerMessage, { t: T }>;
        await new Promise((done) => setTimeout(done, 10));
      }
      throw new Error(`no ${t}`);
    };
    return { ws, say, wait };
  };
  const [a, b] = [await device(), await device()];
  a.say('not json');
  a.say({ t: 'create', ...look, ...setup });
  const { room: made } = await a.wait('room');
  expect([...made.code].every((c) => CODE_LETTERS.includes(c))).toBe(true);
  b.say({ t: 'join', code: 'ZZZZ' === made.code ? 'XXXX' : 'ZZZZ', ...look });
  expect((await b.wait('error')).text).toContain('No room');
  b.say({ t: 'join', code: made.code.toLowerCase(), ...look, name: 'Bo' });
  await a.wait('room', (m) => m.room.members.length === 2);
  a.say({ t: 'start' });
  await b.wait('snap', (m) => m.balls.some((ball) => (ball.flags & 1) > 0));
  b.say({ t: 'jump', angle: 60, dir: 1 });
  await a.wait('snap', (m) => m.balls[1].jumps === 1);
  b.say({ t: 'leave' });
  await a.wait('snap', (m) => m.balls.length === 1);
  a.ws.close();
});

test('everyone is told once when a power works, and never when it does nothing', () => {
  const { r, inbox, go } = room();
  const used = (i: number) => inbox[i].flatMap((m) => (m.t === 'snap' ? m.used ?? [] : []));
  r.handle(1, { t: 'start' });
  go(0.5);
  r.handle(2, { t: 'power', id: 'double' }); // it is on the ground
  r.handle(2, { t: 'power', id: 'rewind' }); // it has none
  go(0.2);
  expect(used(0)).toEqual([]);
  r.handle(2, { t: 'jump', angle: 60, dir: 1 });
  go(0.4);
  r.handle(2, { t: 'double', dir: 1 });
  go(0.5);
  expect(used(0)).toEqual([[2, POWER_IDS.indexOf('double')]]);
  expect(used(1)).toEqual(used(0));
});

function booth(n: number) {
  const screen: ServerMessage[] = [];
  const r = new Room('BCDF', setup, undefined, (m) => screen.push(m));
  const inbox: ServerMessage[][] = [];
  const add = () => {
    const mail: ServerMessage[] = [];
    inbox.push(mail);
    return r.join({ ...look, name: `P${inbox.length}` }, (m) => mail.push(m));
  };
  for (let i = 0; i < n; i++) add();
  const go = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) r.step(); };
  const info = () => screen.findLast((m) => m.t === 'room')!.room;
  return { r, screen, inbox, add, go, info };
}

test('a booth starts a race by itself, sooner when more people wait', () => {
  const { r, add, go, info, screen } = booth(1);
  expect(info().line).toEqual({ ids: [1], startsIn: WAIT.alone });
  go(2);
  add();
  expect(info().line).toEqual({ ids: [1, 2], startsIn: WAIT.some });
  go(WAIT.some - 0.5);
  expect(r.playing).toBe(false);
  go(1);
  expect(r.playing).toBe(true);
  expect(screen.some((m) => m.t === 'begin')).toBe(true);
  expect(info().playing).toEqual([1, 2]);
});

test('no race starts while someone plays on the big screen, or with nobody in line', () => {
  const { r, go, info } = booth(2);
  r.handleScreen({ t: 'hold', on: true });
  go(40);
  expect([r.playing, info().line!.startsIn]).toEqual([false, null]);
  r.handleScreen({ t: 'hold', on: false });
  expect(info().line!.startsIn).toBe(WAIT.some);
  r.leave(1);
  r.leave(2);
  go(40);
  expect([r.playing, info().line]).toEqual([false, { ids: [], startsIn: null }]);
});

test('the line moves on, and people who did not race are first next time', () => {
  const { r, inbox, go, info } = booth(MAX_PLAYERS + 2);
  go(WAIT.full + 0.5);
  expect(info().playing).toEqual([1, 2, 3, 4, 5, 6]);
  // Those still waiting are not sent the race.
  expect(inbox[6].some((m) => m.t === 'begin' || m.t === 'snap')).toBe(false);
  for (let id = 1; id <= MAX_PLAYERS; id++) r.handle(id, { t: 'jump', angle: 45, dir: 1 });
  go(61);
  expect(r.playing).toBe(false);
  expect(info().line).toEqual({ ids: [7, 8, 1, 2, 3, 4, 5, 6], startsIn: expect.any(Number) });
  go(BETWEEN_RACES);
  expect(info().playing).toEqual([7, 8, 1, 2, 3, 4]);
});

test('someone who never jumps loses their place', () => {
  const { r, inbox, go, info } = booth(2);
  go(WAIT.some + 0.5);
  r.handle(1, { t: 'jump', angle: 45, dir: 1 });
  go(61);
  expect(info().members.map((m) => m.id)).toEqual([1]);
  expect(inbox[1].at(-1)).toMatchObject({ t: 'error' });
});

test('when everyone in a race leaves, the big screen is told it ended', () => {
  const { r, screen, go } = booth(1);
  go(WAIT.alone + 0.5);
  r.leave(1);
  expect(r.playing).toBe(false);
  expect(screen.some((m) => m.t === 'over' && m.results.length === 0)).toBe(true);
});

test('phones cannot run the booth, and a line holds only so many', () => {
  const { r, add, info } = booth(MAX_LINE);
  expect(add()).toBeNull();
  r.handle(1, { t: 'start' });
  r.handle(1, { t: 'setup', mode: 'turns', level: 4, place: 'lava' });
  r.handle(1, { t: 'hold', on: true });
  expect([r.playing, info().level, info().place, info().line!.startsIn]).toEqual([false, 0, 'grass', WAIT.full]);
  r.handleScreen({ t: 'setup', mode: 'together', level: 4, place: 'lava' });
  expect([info().level, info().place]).toEqual([4, 'lava']);
});
