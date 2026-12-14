// A small static server for the rendered preview. Storefront paths (/collections/workwear) open the
// route rendered for them; /_/<name> opens any route by name; unknown paths get the 404 page.
// ?section_id=<id> on any page answers with only that section, like Shopify's Section Rendering API.
// Usage: npm run preview:serve (port 4318, or PREVIEW_PORT).
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import path from 'node:path';
import { z } from 'zod';
import { FIXTURES_DIR } from './fixtures/load.ts';
import { APP_STUBS_DIR } from './render-page.ts';
import { MANIFEST_FILE, PREVIEW_DIR, REPO_ROOT } from './theme.ts';

export const DEFAULT_PORT = 4318;

export const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** URL prefix → folder it serves from. */
export const STATIC_FOLDERS: [string, string][] = [
  ['/assets/', path.join(REPO_ROOT, 'assets')],
  ['/images/', path.join(FIXTURES_DIR, 'images')],
  ['/fonts/fraunces/', path.join(REPO_ROOT, 'node_modules/@fontsource-variable/fraunces/files')],
  ['/fonts/inter/', path.join(REPO_ROOT, 'node_modules/@fontsource-variable/inter/files')],
  ['/harness/', APP_STUBS_DIR],
];

const manifestSchema = z.array(
  z.object({
    name: z.string(),
    path: z.string(),
    query: z.string(),
    file: z.string(),
    sections: z.record(z.string(), z.string()),
  }),
);
type Manifest = z.infer<typeof manifestSchema>;
type ManifestEntry = Manifest[number];

/** The Section Rendering API's parameter: it picks a section and is not part of the page's own query. */
export const SECTION_PARAM = 'section_id';

/** Resolves a file inside a folder, refusing paths that climb out of it. */
export function safeJoin(folder: string, relative: string): string | undefined {
  const decoded = decodeURIComponent(relative);
  const file = path.resolve(folder, decoded);
  return file.startsWith(folder + path.sep) ? file : undefined;
}

export function findPage(manifest: Manifest, url: URL): ManifestEntry | undefined {
  if (url.pathname.startsWith('/_/')) {
    return manifest.find((entry) => entry.name === url.pathname.slice(3));
  }
  const query = new URLSearchParams(url.search);
  query.delete(SECTION_PARAM);
  query.sort();
  const exact = manifest.find((entry) => entry.path === url.pathname && entry.query === query.toString());
  return exact ?? manifest.find((entry) => entry.path === url.pathname);
}

/** The page's file, or with ?section_id= only that section's file; undefined when the page has no such section. */
export function pageFile(entry: ManifestEntry, url: URL): string | undefined {
  const sectionId = url.searchParams.get(SECTION_PARAM);
  return sectionId === null ? entry.file : entry.sections[sectionId];
}

function send(response: ServerResponse, status: number, file: string): void {
  response.writeHead(status, {
    'Content-Type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  createReadStream(file).pipe(response);
}

export function handler(manifest: Manifest) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    const url = new URL(request.url ?? '/', 'http://preview.local');
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end('The preview only serves pages.');
      return;
    }
    for (const [prefix, folder] of STATIC_FOLDERS) {
      if (!url.pathname.startsWith(prefix)) continue;
      const file = safeJoin(folder, url.pathname.slice(prefix.length));
      if (file && existsSync(file) && statSync(file).isFile()) send(response, 200, file);
      else response.writeHead(404).end('Not found');
      return;
    }
    const entry = findPage(manifest, url);
    if (entry) {
      const file = pageFile(entry, url);
      if (file) send(response, 200, path.join(PREVIEW_DIR, file));
      else response.writeHead(404).end(`No section "${url.searchParams.get(SECTION_PARAM) ?? ''}" on this page`);
      return;
    }
    const notFound = manifest.find((entry) => entry.name === '404');
    if (notFound) send(response, 404, path.join(PREVIEW_DIR, notFound.file));
    else response.writeHead(404).end('Not found');
  };
}

export function startServer(port: number): Server {
  if (!existsSync(MANIFEST_FILE)) throw new Error('Nothing to serve: run npm run preview:build first');
  const manifest = manifestSchema.parse(JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')));
  return createServer(handler(manifest)).listen(port, '127.0.0.1');
}

if (import.meta.filename === process.argv[1]) {
  const port = Number(process.env.PREVIEW_PORT ?? DEFAULT_PORT);
  startServer(port).on('listening', () => {
    process.stdout.write(`Preview on http://127.0.0.1:${port}\n`);
  });
}
