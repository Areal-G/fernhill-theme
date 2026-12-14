// Renders every route to preview/<name>.html, each of its sections to preview/sections/<name>/<id>.html,
// and writes preview/routes.json for the server.
// Usage: npm run preview:build
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadFixtures, type Fixtures } from './fixtures/load.ts';
import { renderRoutePage, type RenderedPage } from './render-page.ts';
import { checkRoutes, loadRoutes } from './routes/index.ts';
import type { Route } from './routes/types.ts';
import { MANIFEST_NAME, PREVIEW_DIR, REPO_ROOT, loadTheme, type ManifestEntry } from './theme.ts';

function queryString(route: Route): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  query.sort();
  return query.toString();
}

export interface BuildOptions {
  /** Folder to write to, emptied first; preview/ by default. */
  outDir?: string;
  /** The routes to render; every route in tools/preview/routes by default. */
  routes?: Route[];
  /** The sample shop data; fixtures/ by default. */
  fixtures?: Fixtures;
}

export async function buildPreview(options: BuildOptions = {}): Promise<ManifestEntry[]> {
  const outDir = options.outDir ?? PREVIEW_DIR;
  const routes = options.routes ?? (await loadRoutes());
  checkRoutes(routes, REPO_ROOT);
  const fixtures = options.fixtures ?? loadFixtures();
  const theme = loadTheme();
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const manifest: ManifestEntry[] = [];
  for (const route of routes) {
    let page: RenderedPage;
    try {
      page = await renderRoutePage(route, fixtures, theme);
    } catch (error) {
      throw new Error(`Route ${route.name} (templates/${route.template}.json) failed: ${String(error)}`, {
        cause: error,
      });
    }
    const file = `${route.name}.html`;
    writeFileSync(path.join(outDir, file), page.html);
    const sectionDir = path.join(outDir, 'sections', route.name);
    mkdirSync(sectionDir, { recursive: true });
    const sections: Record<string, string> = {};
    for (const [id, html] of page.sections) {
      sections[id] = `sections/${route.name}/${id}.html`;
      writeFileSync(path.join(outDir, sections[id]), html);
    }
    manifest.push({ name: route.name, path: route.path, query: queryString(route), file, sections });
  }
  writeFileSync(path.join(outDir, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (import.meta.filename === process.argv[1]) {
  const manifest = await buildPreview();
  process.stdout.write(`Rendered ${manifest.length} pages to preview/\n`);
}
