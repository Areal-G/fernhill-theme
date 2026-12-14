import { expect } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { renderPage, squish } from './theme.ts';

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
