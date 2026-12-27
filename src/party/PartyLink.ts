import { PARTY_PATH, type ClientMessage, type Look, type ServerMessage, type Setup } from './protocol';

/** The connection from this device to its room. */
export class PartyLink {
  private readonly socket: WebSocket;
  private closed = false;

  constructor(first: ({ t: 'create' } & Look & Setup) | ({ t: 'join'; code: string } & Look), onMessage: (message: ServerMessage) => void, onLost: () => void) {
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
    this.closed = true;
    this.socket.close();
  }
}
