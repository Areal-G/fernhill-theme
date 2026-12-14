import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkRoutes, loadRoutes } from '../../../tools/preview/routes/index.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';
import { MINI_THEME } from '../support/engine.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('route files', () => {
  it('load from every file in the routes folder', async () => {
    const routes = await loadRoutes();
    expect(() => {
      checkRoutes(routes, REPO_ROOT);
    }).not.toThrow();
  });

  it('must export a route list', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'fernhill-routes-'));
    dirs.push(dir);
    writeFileSync(path.join(dir, 'broken.ts'), 'export const routes = [];\n');
    await expect(loadRoutes(dir)).rejects.toThrow('routes/broken.ts should export default defineRoutes([...])');
  });
});

describe('checkRoutes', () => {
  const route = { name: 'product', template: 'product', path: '/products/x' };

  it('accepts routes with existing templates', () => {
    expect(() => {
      checkRoutes([route], MINI_THEME);
    }).not.toThrow();
  });

  it('rejects duplicate names, bad names, bad paths and missing templates', () => {
    expect(() => {
      checkRoutes([route, route], MINI_THEME);
    }).toThrow('Two routes are named "product"');
    expect(() => {
      checkRoutes([{ ...route, name: 'Product Page' }], MINI_THEME);
    }).toThrow('lowercase-with-dashes');
    expect(() => {
      checkRoutes([{ ...route, path: 'products/x' }], MINI_THEME);
    }).toThrow('path should start with /');
    expect(() => {
      checkRoutes([{ ...route, template: 'cart' }], MINI_THEME);
    }).toThrow('templates/cart.json does not exist');
  });
});
