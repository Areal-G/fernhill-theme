// Collects the routes from every file in this folder. Each area of the theme keeps its own file
// (foundation.ts, home.ts, collection.ts, …) so parallel work never edits the same list.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Route } from './types.ts';

const ROUTES_DIR = import.meta.dirname;
const NOT_ROUTE_FILES = new Set(['index.ts', 'types.ts']);
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function isRouteList(value: unknown): value is Route[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'object' && item !== null && 'name' in item);
}

export function templateFile(themeRoot: string, template: string): string {
  return path.join(themeRoot, 'templates', `${template}.json`);
}

export function checkRoutes(routes: Route[], themeRoot: string): void {
  const names = new Set<string>();
  for (const route of routes) {
    if (!NAME.test(route.name)) throw new Error(`Route name "${route.name}" should be lowercase-with-dashes`);
    if (names.has(route.name)) throw new Error(`Two routes are named "${route.name}"`);
    names.add(route.name);
    if (!route.path.startsWith('/')) throw new Error(`Route ${route.name}: path should start with /`);
    if (!existsSync(templateFile(themeRoot, route.template))) {
      throw new Error(`Route ${route.name}: templates/${route.template}.json does not exist`);
    }
  }
}

export async function loadRoutes(dir = ROUTES_DIR): Promise<Route[]> {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.ts') && !NOT_ROUTE_FILES.has(file))
    .sort();
  const routes: Route[] = [];
  for (const file of files) {
    const module = (await import(pathToFileURL(path.join(dir, file)).href)) as { default?: unknown };
    if (!isRouteList(module.default)) throw new Error(`routes/${file} should export default defineRoutes([...])`);
    routes.push(...module.default);
  }
  return routes;
}
