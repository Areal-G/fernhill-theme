// Renders one section with chosen settings and blocks, so render tests can cover setting and block
// variations without adding templates a merchant would see. Values go through the preview's own
// setting resolver, exactly as values from a JSON template would. App blocks need the full page
// renderer (see renderPage), so this helper refuses them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import { buildStore } from '../../../tools/preview/drops/store.ts';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { readSchema } from '../../../tools/preview/schema.ts';
import { resolveSettings, type Resources } from '../../../tools/preview/settings.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';
import { fixtures, renderInTheme, renderPage, squish } from './theme.ts';

export interface SectionBlockInput {
  type: string;
  settings?: Record<string, unknown>;
}

export interface SectionInput {
  settings?: Record<string, unknown>;
  blocks?: SectionBlockInput[];
}

function find<T>(map: Map<string, T>, handle: string, kind: string): T {
  const value = map.get(handle);
  if (value === undefined) throw new Error(`No ${kind} "${handle}" in the fixtures`);
  return value;
}

function resources(route: Partial<Route>): Resources {
  const store = buildStore(fixtures, { path: route.path ?? '/', query: new URLSearchParams() });
  const unsupported = (kind: string) => () => {
    throw new Error(`renderSection does not resolve ${kind} settings; render the page instead`);
  };
  return {
    image: (file) => store.images.create({ file, alt: '', focal_point: '50% 50%' }),
    collection: (handle) => find(store.collections, handle, 'collection'),
    product: (handle) => find(store.products, handle, 'product'),
    blog: (handle) => find(store.blogs, handle, 'blog'),
    article: unsupported('article'),
    page: (handle) => find(store.pages, handle, 'page'),
    linklist: unsupported('menu'),
  };
}

/** Renders sections/<type>.liquid with the given settings and blocks; missing settings use the schema defaults. */
export async function renderSection(
  type: string,
  input: SectionInput = {},
  route: Partial<Route> = {},
  scope: Record<string, unknown> = {},
): Promise<string> {
  const file = `sections/${type}.liquid`;
  const source = readFileSync(path.join(REPO_ROOT, file), 'utf8');
  const schema = readSchema(source, file);
  const lookup = resources(route);
  const blocks = (input.blocks ?? []).map((block, index) => {
    const definition = schema.blocks.find((candidate) => candidate.type === block.type);
    if (!definition || block.type === '@app') throw new Error(`${file} has no "${block.type}" block to render here`);
    const id = `block-${String(index + 1)}`;
    const settings = resolveSettings(definition.settings, block.settings ?? {}, lookup, `${file} block ${id}`);
    return { id, type: block.type, settings, shopify_attributes: '' };
  });
  const section = {
    id: `test-${type}`,
    settings: resolveSettings(schema.settings, input.settings ?? {}, lookup, file),
    blocks,
    index: 1,
  };
  return renderInTheme(source, route, { ...scope, section });
}

/**
 * Renders a route and returns one section of its template, whitespace squished, from its wrapper
 * to the next section or section group.
 */
export async function templateSection(route: Route, key: string): Promise<string> {
  const html = squish(await renderPage(route));
  const id = `shopify-section-template--${route.template.replace(/[/.]/g, '-')}__${key}`;
  const start = html.indexOf(`id="${id}"`);
  expect(start, `${key} section`).toBeGreaterThan(-1);
  const next = html.slice(start + 1).search(/id="shopify-section-|<!-- BEGIN sections/);
  return next === -1 ? html.slice(start) : html.slice(start, start + 1 + next);
}

/** The JSON inside the first <script type="application/json" data-…> with this attribute. */
export function jsonScript(html: string, attribute: string): unknown {
  const match = new RegExp(`<script type="application/json" ${attribute}>([\\s\\S]*?)</script>`).exec(html);
  if (!match?.[1]) throw new Error(`No ${attribute} script`);
  return JSON.parse(match[1]);
}
