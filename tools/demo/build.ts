// Builds the public demo into dist/: every demo page rendered like the preview, the files the pages load,
// the browser bag (tools/demo/browser) with the data it needs, and a Netlify _redirects file that gives each
// page its storefront URL. The result is plain files; any host that follows _redirects can serve it.
// Usage: npm run demo:build
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildPreview } from '../preview/build.ts';
import { loadFixtures } from '../preview/fixtures/load.ts';
import { loadRoutes } from '../preview/routes/index.ts';
import { STATIC_FOLDERS } from '../preview/serve.ts';
import { REPO_ROOT, loadTheme } from '../preview/theme.ts';
import { bagLabels, buildCartData, seedLines } from './cart-data.ts';
import { demoRedirects, formatRedirects, PAGES_PREFIX, type DemoPage } from './redirects.ts';
import { demoSite, viewOf, type View } from './routes.ts';

export const DEMO_DIR = path.join(REPO_ROOT, 'dist');
const BROWSER_DIR = path.join(import.meta.dirname, 'browser');
/** Where the demo's own files are served from. */
export const DEMO_FILES = '/_demo/';
/** Served folders the pages and the theme's scripts load from, copied whole; other folders copy what pages use. */
const WHOLE_FOLDERS = new Set(['/assets/', '/images/']);

export interface DemoPageEntry extends DemoPage {
  sections: Record<string, string>;
}

export interface PageSettings {
  view: View;
  cartSectionId: string;
  cartDataUrl: string;
  pagesUrl: string;
  seed: { variant_id: number; quantity: number }[];
  bagLabels: ReturnType<typeof bagLabels>;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The Staff Store app's public demo: the admin where this shop's staff allowances and limits are set. */
export const ADMIN_DEMO_URL = 'https://fernhill-store.arealjagema.com';

export function demoBar(): string {
  return [
    '<aside class="demo-bar" aria-label="Staff view">',
    '<div class="demo-bar__inner page-width">',
    '<p class="demo-bar__text">',
    'You’re signed in as a staff member, so you see staff uniforms, prices and your allowance. ',
    `<a class="demo-bar__admin" href="${ADMIN_DEMO_URL}" target="_blank" rel="noreferrer">Admin side</a></p>`,
    '</div></aside>',
  ].join('');
}

const NOTE_REGION = '<div class="demo-note"><p class="demo-note__text" role="status" data-demo-note></p></div>';

function insertAfter(html: string, marker: RegExp, content: string, label: string): string {
  const match = marker.exec(html);
  if (!match) throw new Error(`Cannot place the ${label}: the page has no ${String(marker)}`);
  const at = match.index + match[0].length;
  return `${html.slice(0, at)}${content}${html.slice(at)}`;
}

function insertBefore(html: string, closing: string, content: string): string {
  const at = html.lastIndexOf(closing);
  if (at === -1) throw new Error(`The page has no ${closing}`);
  return `${html.slice(0, at)}${content}${html.slice(at)}`;
}

/** Adds the demo's stylesheet, settings and script to a rendered page, with the staff bar and the note region. */
export function demoPageHtml(html: string, settings: PageSettings, isBag: boolean): string {
  const json = JSON.stringify(settings).replace(/</g, '\\u003c');
  const head = [
    `<link href="${DEMO_FILES}demo.css" rel="stylesheet" type="text/css" media="all">`,
    ...(isBag ? [`<link href="${settings.cartDataUrl}" rel="preload" as="fetch" crossorigin="anonymous">`] : []),
    `<script type="application/json" id="DemoConfig">${json}</script>`,
    `<script src="${DEMO_FILES}demo.js" type="module"></script>`,
  ].join('');
  let page = insertAfter(
    html,
    /<html\b[^>]*?(?=>)/,
    ` data-demo-view="${escapeHtml(settings.view)}" data-demo-pending`,
    'view',
  );
  page = insertBefore(page, '</head>', head);
  page = insertAfter(page, /<a class="skip-link[^>]*>[\s\S]*?<\/a>/, demoBar(), 'staff bar');
  return insertBefore(page, '</body>', NOTE_REGION);
}

function listFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
}

/** Copies the served folders: whole for the theme's assets and the photos, only what the pages use for the rest. */
function copyServedFiles(outDir: string, pageFiles: string[]): void {
  const used = new Set<string>();
  for (const file of pageFiles) {
    for (const [, url] of readFileSync(file, 'utf8').matchAll(/["'(](\/[\w./-]+)/g)) if (url) used.add(url);
  }
  for (const [prefix, folder] of STATIC_FOLDERS) {
    const target = path.join(outDir, prefix);
    if (WHOLE_FOLDERS.has(prefix)) {
      cpSync(folder, target, { recursive: true });
      continue;
    }
    for (const file of listFiles(folder)) {
      if (!used.has(`${prefix}${file}`)) continue;
      mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
      copyFileSync(path.join(folder, file), path.join(target, file));
    }
  }
}

export interface DemoBuild {
  pages: DemoPageEntry[];
}

export async function buildDemo(outDir = DEMO_DIR): Promise<DemoBuild> {
  const theme = loadTheme();
  const site = demoSite(await loadRoutes(), loadFixtures());
  rmSync(outDir, { recursive: true, force: true });
  const pagesDir = path.join(outDir, PAGES_PREFIX);
  const manifest = await buildPreview({ outDir: pagesDir, routes: site.routes, fixtures: site.fixtures });
  rmSync(path.join(pagesDir, 'routes.json'));

  const views = new Map(site.routes.map((route) => [route.name, viewOf(route)]));
  const pages: DemoPageEntry[] = manifest.map((entry) => ({
    name: entry.name,
    path: entry.path,
    query: entry.query,
    file: `${PAGES_PREFIX}${entry.file}`,
    view: views.get(entry.name) ?? 'shopper',
    sections: Object.fromEntries(Object.entries(entry.sections).map(([id, file]) => [id, `${PAGES_PREFIX}${file}`])),
  }));

  const cartData = await buildCartData(site.fixtures, theme);
  const demoDir = path.join(outDir, DEMO_FILES);
  mkdirSync(demoDir, { recursive: true });
  for (const file of readdirSync(BROWSER_DIR)
    .filter((name) => /\.(js|css)$/.test(name))
    .sort()) {
    copyFileSync(path.join(BROWSER_DIR, file), path.join(demoDir, file));
  }
  writeFileSync(path.join(demoDir, 'cart.json'), `${JSON.stringify(cartData)}\n`);
  writeFileSync(path.join(demoDir, 'pages.json'), `${JSON.stringify(pages)}\n`);

  const seed = seedLines(site.fixtures);
  const labels = bagLabels(theme);
  for (const page of pages) {
    const file = path.join(outDir, page.file);
    const settings: PageSettings = {
      view: page.view,
      cartSectionId: cartData.view.sectionId,
      cartDataUrl: `${DEMO_FILES}cart.json`,
      pagesUrl: `${DEMO_FILES}pages.json`,
      seed,
      bagLabels: labels,
    };
    const isBag = cartData.view.sectionId in page.sections;
    writeFileSync(file, demoPageHtml(readFileSync(file, 'utf8'), settings, isBag));
  }

  copyServedFiles(
    outDir,
    pages.flatMap((page) => [
      path.join(outDir, page.file),
      ...Object.values(page.sections).map((file) => path.join(outDir, file)),
    ]),
  );
  const notFound = pages.find((page) => page.name === '404');
  if (!notFound) throw new Error('The demo needs the 404 route');
  writeFileSync(path.join(outDir, '_redirects'), formatRedirects(demoRedirects(pages, notFound.file)));
  if (existsSync(path.join(outDir, 'index.html'))) throw new Error('dist/index.html would shadow the home page rule');
  return { pages };
}

if (import.meta.filename === process.argv[1]) {
  const { pages } = await buildDemo();
  process.stdout.write(`Built the demo: ${String(pages.length)} pages in dist/\n`);
}
