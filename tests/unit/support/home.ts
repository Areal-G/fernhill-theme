import { expect } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { renderPage, squish } from './theme.ts';

export const homeRoute: Route = { name: 'home', template: 'index', path: '/' };

/** One section of the home page as templates/index.json sets it up, with whitespace squished. */
export async function homeSection(key: string, overrides: Partial<Route> = {}): Promise<string> {
  const html = squish(await renderPage({ ...homeRoute, ...overrides }));
  const start = html.indexOf(`id="shopify-section-template--index__${key}"`);
  expect(start, `${key} section`).toBeGreaterThan(-1);
  const length = html.slice(start + 1).search(/id="shopify-section-|<\/main>/);
  expect(length, `end of the ${key} section`).toBeGreaterThan(-1);
  return html.slice(start, start + 1 + length);
}
