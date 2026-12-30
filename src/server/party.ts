import type { IncomingMessage, Server } from 'node:http';
import { randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { cleanCode, CODE_LENGTH, CODE_LETTERS, PARTY_PATH, type ClientMessage, type ServerMessage } from '../party/protocol';
import { STEP } from '../sim/constants';
import { Room } from './Room';

const MAX_ROOMS = 200;
const MAX_MESSAGE_BYTES = 1024;
/** Far more than a person can press. */
const MAX_MESSAGES_PER_SECOND = 40;
const FORGOTTEN_MS = 10 * 60_000;
const PING_MS = 10_000;
/** After a pause of the whole computer, skip ahead instead of racing to catch up. */
const MAX_CATCH_UP_STEPS = 12;
/** A device this far behind misses snapshots until it catches up. */
const MAX_WAITING_BYTES = 200_000;

/** Whether a request wants to join the rooms. The address comes from the network, so it is not parsed: that can fail. */
export const wantsParty = (request: IncomingMessage) => request.url?.split('?')[0] === PARTY_PATH;

/** Adds multiplayer rooms to a web server. Returns a function that stops them. */
export function addParty(server: Pick<Server, 'on' | 'off'>): () => void {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const rooms = new Map<string, Room>();

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!wantsParty(request)) return;
    sockets.handleUpgrade(request, socket, head, (ws) => connect(ws, request));
  };
  server.on('upgrade', onUpgrade);

  function connect(ws: WebSocket, request: IncomingMessage): void {
    let room: Room | null = null;
    let id = 0;
    /** This device is the big screen of the room. */
    let screen = false;
    let alive = true;
    let second = 0;
    let count = 0;
    const send = (message: ServerMessage) => {
      if (ws.readyState !== ws.OPEN || (message.t === 'snap' && !message.blocks && ws.bufferedAmount > MAX_WAITING_BYTES)) return;
      ws.send(JSON.stringify(message));
    };
    const enter = (to: Room, look: Extract<ClientMessage, { t: 'create' | 'join' }>) => {
      const seat = to.join(look, send);
      if (seat === null) {
        send({ t: 'error', text: 'That room is full.' });
        return;
      }
      room = to;
      id = seat;
    };

    ws.on('message', (data) => {
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) [second, count] = [now, 0];
      if (++count > MAX_MESSAGES_PER_SECOND) {
        ws.terminate();
        return;
      }
      const message = parse(String(data));
      if (!message) return;
      try {
        receive(message);
      } catch {
        // Only a message made to cause trouble gets here. It must not take the other rooms down.
        ws.terminate();
      }
    });
    const receive = (message: ClientMessage) => {
      if (message.t === 'leave') {
        ws.terminate();
        return;
      }
      if (room) {
        if (screen) room.handleScreen(message);
        else room.handle(id, message);
      } else if (message.t === 'create' || message.t === 'host') {
        const code = newCode(rooms);
        if (!code) {
          send({ t: 'error', text: 'Too many rooms are open. Try again soon.' });
          return;
        }
        const created = new Room(code, message, localAddress(request), message.t === 'host' ? send : null);
        rooms.set(code, created);
        if (message.t === 'create') {
          enter(created, message);
          return;
        }
        room = created;
        screen = true;
        created.tellRoom();
      } else if (message.t === 'join') {
        const found = rooms.get(cleanCode(String(message.code)));
        if (found && found.isBooth !== (message.line === true)) {
          send({ t: 'error', text: found.isBooth ? 'That code is for a booth. Scan it from the big screen.' : 'That code is not for a booth.' });
        } else if (found) enter(found, message);
        else send({ t: 'error', text: message.line ? 'That race has closed. Scan the code on the big screen again.' : 'No room has that code.' });
      }
    };
    ws.on('pong', () => (alive = true));
    ws.on('error', () => ws.terminate());
    const ping = setInterval(() => {
      if (!alive) ws.terminate();
      alive = false;
      if (ws.readyState === ws.OPEN) ws.ping();
    }, PING_MS);
    ws.on('close', () => {
      clearInterval(ping);
      if (screen) room?.close('The big screen was closed. Scan its code again.');
      else room?.leave(id);
      if (screen || (room?.empty && !room.isBooth)) rooms.delete(room!.code);
    });
  }

  let last = performance.now();
  let owed = 0;
  const clock = setInterval(() => {
    const now = performance.now();
    owed = Math.min(owed + (now - last) / 1000 / STEP, MAX_CATCH_UP_STEPS);
    last = now;
    for (; owed >= 1; owed--) for (const room of rooms.values()) room.step();
  }, 8);
  const sweep = setInterval(() => {
    for (const [code, room] of rooms) {
      // A booth stays open all day. It closes when its big screen does.
      if (room.isBooth || Date.now() - room.lastUsed < FORGOTTEN_MS) continue;
      room.close('The room closed because nobody was playing.');
      rooms.delete(code);
    }
  }, 60_000);

  return () => {
    server.off('upgrade', onUpgrade);
    clearInterval(clock);
    clearInterval(sweep);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  };
}

function parse(text: string): ClientMessage | null {
  try {
    const message: unknown = JSON.parse(text);
    return typeof message === 'object' && message !== null && 't' in message ? (message as ClientMessage) : null;
  } catch {
    return null;
  }
}

function newCode(rooms: Map<string, Room>): string | null {
  if (rooms.size >= MAX_ROOMS) return null;
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    if (!rooms.has(code)) return code;
  }
}

/** Someone who opened the game as localhost needs this computer's address to share. Nobody else is told it. */
function localAddress(request: IncomingMessage): string | undefined {
  const host = request.headers.host ?? '';
  if (!/^(localhost|127\.0\.0\.1)(:|$)/.test(host)) return undefined;
  const port = host.split(':')[1];
  const found = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'));
  return found && `http://${found.address}${port ? `:${port}` : ''}`;
}
