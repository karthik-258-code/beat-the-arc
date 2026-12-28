import { PARTY_PATH, type ClientMessage, type ServerMessage } from './protocol';

/** The connection from this device to its room. */
export class PartyLink {
  private readonly socket: WebSocket;
  private closed = false;

  constructor(first: Extract<ClientMessage, { t: 'create' | 'join' | 'host' }>, onMessage: (message: ServerMessage) => void, onLost: () => void) {
    this.socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${PARTY_PATH}`);
    this.socket.addEventListener('open', () => this.send(first));
    this.socket.addEventListener('message', (event) => {
      if (!this.closed) onMessage(JSON.parse(event.data as string) as ServerMessage);
    });
    this.socket.addEventListener('close', () => {
      if (!this.closed) onLost();
      this.closed = true;
    });
  }

  readonly send = (message: ClientMessage): void => {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  };

  close(): void {
    this.send({ t: 'leave' });
    this.closed = true;
    this.socket.close();
  }
}
