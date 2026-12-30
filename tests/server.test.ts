import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { PARTY_PATH, type ServerMessage } from '../src/party/protocol';
import { addParty } from '../src/server/party';

let server: Server;
let stop: () => void;
let port: number;

beforeEach(async () => {
  server = createServer();
  stop = addParty(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => {
  stop();
  server.closeAllConnections();
  server.close();
});

const open = async () => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${PARTY_PATH}`);
  await new Promise((done, fail) => ws.once('open', done).once('error', fail));
  return ws;
};
const answer = (ws: WebSocket) => new Promise<ServerMessage>((done) => ws.once('message', (data) => done(JSON.parse(String(data)) as ServerMessage)));
const look = { name: 'Ana', ball: 'red', power: 'double', mode: 'together', level: 0, place: 'grass' };

/** An object that throws when it is turned into text. */
const trap = { toString: 1, valueOf: 1 };

test('a message made to break the server only closes its own connection', async () => {
  const problems: unknown[] = [];
  const note = (error: unknown) => problems.push(error);
  process.on('uncaughtException', note);
  try {
    for (const bad of [{ ...look, t: 'create', name: trap }, { ...look, t: 'join', code: trap }]) {
      const ws = await open();
      ws.on('error', () => {});
      const closed = new Promise((done) => ws.once('close', done));
      ws.send(JSON.stringify(bad));
      await Promise.race([closed, new Promise((done) => setTimeout(done, 500))]);
      ws.terminate();
    }
    expect(problems).toEqual([]);
    const good = await open();
    const first = answer(good);
    good.send(JSON.stringify({ ...look, t: 'create' }));
    expect((await first).t).toBe('room');
    good.terminate();
  } finally {
    process.off('uncaughtException', note);
  }
});

test('an upgrade with a broken address does not stop the server', async () => {
  const problems: unknown[] = [];
  const note = (error: unknown) => problems.push(error);
  process.on('uncaughtException', note);
  try {
    const socket = connect(port, '127.0.0.1');
    socket.on('error', () => {});
    socket.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
    await new Promise((done) => setTimeout(done, 300));
    socket.destroy();
    expect(problems).toEqual([]);
  } finally {
    process.off('uncaughtException', note);
  }
});
