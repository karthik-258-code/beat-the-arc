import type { Server } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

/** Runs the multiplayer rooms inside the development server. */
const party: Plugin = {
  name: 'party',
  configureServer(server) {
    server.httpServer?.once('listening', async () => {
      const { addParty } = (await server.ssrLoadModule('/src/server/party.ts')) as typeof import('./src/server/party');
      const stop = addParty(server.httpServer as Server);
      server.httpServer?.once('close', stop);
    });
  },
};

export default defineConfig({
  plugins: [party],
  // Other devices on the same network can join.
  server: { host: true },
});
