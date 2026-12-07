// serve.ts — a tiny static file server for playing Harbour Lights locally.
// Usage: node serve.ts [--port 8080]   (stdlib only, serves ./game)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function parsePort(argv: string[]): number {
  const flagIndex = argv.indexOf('--port');
  if (flagIndex !== -1 && argv[flagIndex + 1]) {
    const port = Number(argv[flagIndex + 1]);
    if (Number.isInteger(port) && port > 0 && port < 65536) return port;
  }
  return 8080;
}

const gameRoot = resolve(join(dirname(fileURLToPath(import.meta.url)), 'game'));
const port = parsePort(process.argv.slice(2));

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';

    // Resolve inside game/ and refuse anything that escapes it.
    const filePath = resolve(join(gameRoot, normalize(pathname)));
    if (filePath !== gameRoot && !filePath.startsWith(gameRoot + sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden: path outside game/');
      return;
    }

    const body = await readFile(filePath);
    const type = MIME_TYPES[extname(filePath).toLowerCase()] ??
      'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.listen(port, () => {
  console.log(`Harbour Lights serving game/ at http://localhost:${port}/`);
});
