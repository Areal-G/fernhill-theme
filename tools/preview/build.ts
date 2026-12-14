// Renders every route to preview/<name>.html and writes preview/routes.json for the server.
// Usage: npm run preview:build
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadFixtures } from './fixtures/load.ts';
import { renderRoute } from './render-page.ts';
import { checkRoutes, loadRoutes } from './routes/index.ts';
import type { Route } from './routes/types.ts';
import { MANIFEST_FILE, PREVIEW_DIR, REPO_ROOT, loadTheme, type ManifestEntry } from './theme.ts';

function queryString(route: Route): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  query.sort();
  return query.toString();
}

export async function buildPreview(): Promise<ManifestEntry[]> {
  const routes = await loadRoutes();
  checkRoutes(routes, REPO_ROOT);
  const fixtures = loadFixtures();
  const theme = loadTheme();
  rmSync(PREVIEW_DIR, { recursive: true, force: true });
  mkdirSync(PREVIEW_DIR, { recursive: true });

  const manifest: ManifestEntry[] = [];
  for (const route of routes) {
    let html: string;
    try {
      html = await renderRoute(route, fixtures, theme);
    } catch (error) {
      throw new Error(`Route ${route.name} (templates/${route.template}.json) failed: ${String(error)}`, {
        cause: error,
      });
    }
    const file = `${route.name}.html`;
    writeFileSync(path.join(PREVIEW_DIR, file), html);
    manifest.push({ name: route.name, path: route.path, query: queryString(route), file });
  }
  writeFileSync(MANIFEST_FILE, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (import.meta.filename === process.argv[1]) {
  const manifest = await buildPreview();
  process.stdout.write(`Rendered ${manifest.length} pages to preview/\n`);
}
