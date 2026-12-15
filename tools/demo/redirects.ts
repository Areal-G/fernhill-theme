// The demo's Netlify _redirects file: writes it from the rendered pages, reads it back, and answers a request
// with it the way Netlify does, so the local demo server and the link check follow the same rules as the host.
// Only the parts of the format the demo uses are read; anything else is refused rather than half-supported.
import type { View } from './routes.ts';

/** Folder the rendered pages are written to; /_/<route name> opens any of them, as in the preview server. */
export const PAGES_PREFIX = '/_/';

/** Paths Shopify answers with a redirect rather than a page. */
export const ALIASES: { from: string; to: string }[] = [
  { from: '/cart/add', to: '/cart' },
  { from: '/cart/change', to: '/cart' },
  { from: '/cart/update', to: '/cart' },
  { from: '/cart/clear', to: '/cart' },
  { from: '/account/logout', to: '/' },
  { from: '/collections/all', to: '/collections' },
];

/** Pages Shopify skips for a customer who is already signed in, as every visitor to the demo is. */
export const SIGNED_IN_ALIASES: { from: string; to: string }[] = [
  { from: '/account/login', to: '/account' },
  { from: '/account/register', to: '/account' },
];

export type RedirectStatus = 200 | 301 | 302 | 404;

export interface RedirectRule {
  from: string;
  to: string;
  status: RedirectStatus;
  force: boolean;
}

export interface DemoPage {
  name: string;
  path: string;
  query: string;
  /** The page's file, from the site root: /_/home.html. */
  file: string;
  view: View;
}

function pick(pages: DemoPage[], view: View): DemoPage | undefined {
  const forView = pages.filter((page) => page.view === view);
  return forView.find((page) => page.query === '') ?? forView[0];
}

/**
 * Shopify's redirects first, then one rule per route name, then for each storefront path the page a signed-in
 * staff member sees, or the shopper page where staff have no version of their own. Every visitor sees the
 * staff shop. Every rule is forced, so a file of the same name never shadows it.
 */
export function demoRedirects(pages: DemoPage[], notFoundFile: string): RedirectRule[] {
  const rules: RedirectRule[] = [...ALIASES, ...SIGNED_IN_ALIASES].map(({ from, to }) => ({
    from,
    to,
    status: 302 as const,
    force: true,
  }));
  for (const page of pages) {
    rules.push({ from: `${PAGES_PREFIX}${page.name}`, to: page.file, status: 200, force: true });
  }
  const byPath = new Map<string, DemoPage[]>();
  for (const page of pages) byPath.set(page.path, [...(byPath.get(page.path) ?? []), page]);
  for (const [path, group] of byPath) {
    const page = pick(group, 'staff') ?? pick(group, 'shopper');
    if (page) rules.push({ from: path, to: page.file, status: 200, force: true });
  }
  rules.push({ from: '/*', to: notFoundFile, status: 404, force: false });
  return rules;
}

export function formatRedirects(rules: RedirectRule[]): string {
  const rows = rules.map((rule) => [rule.from, rule.to, `${String(rule.status)}${rule.force ? '!' : ''}`]);
  const widths = [0, 1].map((column) => Math.max(...rows.map((row) => row[column]?.length ?? 0)));
  const lines = rows.map((row) =>
    row
      .map((cell, column) => cell.padEnd(widths[column] ?? 0))
      .join('  ')
      .trimEnd(),
  );
  return `# Written by npm run demo:build from the preview routes. Do not edit.\n${lines.join('\n')}\n`;
}

const STATUSES = new Set<number>([200, 301, 302, 404]);

export function parseRedirects(text: string): RedirectRule[] {
  const rules: RedirectRule[] = [];
  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const fail = (detail: string) => new Error(`_redirects line ${String(index + 1)}: ${detail}`);
    const [from, to, statusText = '301', ...conditions] = line.split(/\s+/);
    if (conditions.length > 0) throw fail(`unsupported condition "${conditions.join(' ')}"`);
    if (!from?.startsWith('/') || !to || to.includes('=')) throw fail('the demo only uses "from to status" rules');
    const match = /^(\d{3})(!?)$/.exec(statusText);
    const status = Number(match?.[1]);
    if (!match || !STATUSES.has(status)) throw fail(`unsupported status "${statusText}"`);
    rules.push({ from, to, status: status as RedirectStatus, force: match[2] === '!' });
  }
  return rules;
}

/** Netlify matches with or without a trailing slash. */
function trimSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function matchPath(pattern: string, path: string): Map<string, string> | undefined {
  const values = new Map<string, string>();
  const patternParts = trimSlash(pattern).split('/');
  const pathParts = trimSlash(path).split('/');
  for (const [index, part] of patternParts.entries()) {
    if (part === '*' && index === patternParts.length - 1) {
      values.set('splat', pathParts.slice(index).join('/'));
      return values;
    }
    const value = pathParts[index];
    if (value === undefined) return undefined;
    if (part.startsWith(':')) values.set(part.slice(1), value);
    else if (part !== value) return undefined;
  }
  return patternParts.length === pathParts.length ? values : undefined;
}

export type Resolution =
  | { kind: 'file'; file: string; status: 200 | 404 }
  | { kind: 'redirect'; location: string; status: 301 | 302 }
  | { kind: 'missing' };

/**
 * What Netlify sends for a path: the first rule whose path matches wins, unless it is not forced and a file
 * already exists at the path. Without a matching rule, the file at the path or nothing.
 */
export function resolve(rules: RedirectRule[], path: string, fileExists: (file: string) => boolean): Resolution {
  const ownFile: Resolution = fileExists(path) ? { kind: 'file', file: path, status: 200 } : { kind: 'missing' };
  for (const rule of rules) {
    const values = matchPath(rule.from, path);
    if (!values) continue;
    if (!rule.force && ownFile.kind === 'file') return ownFile;
    const target = rule.to.replace(/:(\w+)/g, (match, name: string) => values.get(name) ?? match);
    if (rule.status === 301 || rule.status === 302) return { kind: 'redirect', location: target, status: rule.status };
    return fileExists(target) ? { kind: 'file', file: target, status: rule.status } : { kind: 'missing' };
  }
  return ownFile;
}
