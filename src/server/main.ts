import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addParty, wantsParty } from './party';

// Serves the built game and its multiplayer rooms: npm run build, then npm start.
const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

const notFound = (response: ServerResponse) => void response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep) || !(await stat(file)).isFile()) return notFound(response);
    // Built files have a new name whenever they change, so browsers can keep them.
    response.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    // The address is broken, or there is no such file.
    notFound(response);
  }
});
addParty(server);
// Nothing else here is more than a page, so such a connection would only stay open for nothing.
server.on('upgrade', (request, socket) => {
  if (!wantsParty(request)) socket.destroy();
});
const port = Number(process.env.PORT) || 8080;
server.listen(port, () => console.log(`The game is on http://localhost:${port}`));
