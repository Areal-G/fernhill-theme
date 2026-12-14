// Serves the built demo (dist/) the way Netlify does: files as they are, and the paths in _redirects through
// the same rules, staff cookie included. Used by the demo's end-to-end tests and to try the demo locally.
// Usage: npm run demo:serve (port 4320, or DEMO_PORT).
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import path from 'node:path';
import { CONTENT_TYPES } from '../preview/serve.ts';
import { DEMO_DIR } from './build.ts';
import { parseRedirects, resolve } from './redirects.ts';

export const DEFAULT_DEMO_PORT = 4320;

export function cookieNames(header: string | undefined): string[] {
  return (header ?? '')
    .split(';')
    .map((part) => part.split('=')[0]?.trim() ?? '')
    .filter(Boolean);
}

export function demoHandler(root: string) {
  const rules = parseRedirects(readFileSync(path.join(root, '_redirects'), 'utf8'));
  /** The file for a decoded URL path, refusing paths that climb out of the folder. */
  const fileFor = (urlPath: string) => {
    const file = path.resolve(root, `.${urlPath}`);
    if (!file.startsWith(path.resolve(root) + path.sep)) return undefined;
    return existsSync(file) && statSync(file).isFile() ? file : undefined;
  };

  return (request: IncomingMessage, response: ServerResponse): void => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end('The demo only serves pages.');
      return;
    }
    const url = new URL(request.url ?? '/', 'http://demo.local');
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      response.writeHead(400).end('Bad path');
      return;
    }
    const result = resolve(rules, pathname, cookieNames(request.headers.cookie), (file) => fileFor(file) !== undefined);
    switch (result.kind) {
      case 'redirect':
        response.writeHead(result.status, { Location: `${result.location}${url.search}` }).end();
        return;
      case 'file': {
        const file = fileFor(result.file);
        if (!file) break;
        response.writeHead(result.status, {
          'Content-Type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        if (request.method === 'HEAD') response.end();
        else createReadStream(file).pipe(response);
        return;
      }
      case 'missing':
        break;
    }
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  };
}

export function startDemoServer(port: number, root = DEMO_DIR): Server {
  if (!existsSync(path.join(root, '_redirects'))) throw new Error('Nothing to serve: run npm run demo:build first');
  return createServer(demoHandler(root)).listen(port, '127.0.0.1');
}

if (import.meta.filename === process.argv[1]) {
  const port = Number(process.env.DEMO_PORT ?? DEFAULT_DEMO_PORT);
  startDemoServer(port).on('listening', () => {
    process.stdout.write(`Demo on http://127.0.0.1:${String(port)}\n`);
  });
}
