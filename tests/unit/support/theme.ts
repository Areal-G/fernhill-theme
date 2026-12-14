import { loadFixtures } from '../../../tools/preview/fixtures/load.ts';
import { renderLiquid, renderRoute } from '../../../tools/preview/render-page.ts';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { loadTheme } from '../../../tools/preview/theme.ts';

export const fixtures = loadFixtures();
export const theme = loadTheme();

export const homeRoute: Route = { name: 'test', template: '404', path: '/' };

/** Renders Liquid against the real theme, as a page on `route` would (signed out, default cart). */
export function renderInTheme(source: string, route: Partial<Route> = {}, scope: Record<string, unknown> = {}) {
  return renderLiquid(source, scope, { ...homeRoute, ...route }, fixtures, theme);
}

export function renderPage(route: Route) {
  return renderRoute(route, fixtures, theme);
}

/** Collapses whitespace so assertions do not depend on how Prettier wrapped the Liquid. */
export function squish(html: string): string {
  return html.replace(/\s+/g, ' ').replace(/> </g, '><').replace(/ >/g, '>').trim();
}
