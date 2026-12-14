import { describe, expect, it } from 'vitest';
import { demoSite, PLACEHOLDER_PAGES, STAFF_CUSTOMER, viewOf } from '../../../tools/demo/routes.ts';
import { loadFixtures } from '../../../tools/preview/fixtures/load.ts';
import { checkRoutes, loadRoutes } from '../../../tools/preview/routes/index.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';

const fixtures = loadFixtures();
const previewRoutes = await loadRoutes();
const site = demoSite(previewRoutes, fixtures);
const paths = new Set(site.routes.map((route) => route.path));
const staffPaths = new Set(site.routes.filter((route) => viewOf(route) === 'staff').map((route) => route.path));

describe('demoSite', () => {
  it('keeps every preview route first, in order', () => {
    expect(site.routes.slice(0, previewRoutes.length)).toEqual(previewRoutes);
  });

  it('passes the preview route checks: unique names, existing templates', () => {
    expect(() => {
      checkRoutes(site.routes, REPO_ROOT);
    }).not.toThrow();
  });

  it('has a page for every product, collection, page, blog and article in the fixtures', () => {
    for (const handle of fixtures.products.keys()) expect(paths).toContain(`/products/${handle}`);
    for (const handle of fixtures.collections.keys()) expect(paths).toContain(`/collections/${handle}`);
    for (const handle of fixtures.pages.keys()) expect(paths).toContain(`/pages/${handle}`);
    for (const [blog, fixture] of fixtures.blogs) {
      expect(paths).toContain(`/blogs/${blog}`);
      for (const article of fixture.articles) expect(paths).toContain(`/blogs/${blog}/${article.handle}`);
    }
  });

  it('uses the staff collection template for the staff collection', () => {
    expect(site.routes.find((route) => route.path === '/collections/staff-uniforms')?.template).toBe(
      'collection.staff',
    );
  });

  it('gives every page a shopper can open a staff version, except sign-in pages and the 404', () => {
    for (const route of site.routes) {
      if (route.template.startsWith('customers/') || route.template === '404') continue;
      expect(staffPaths, route.path).toContain(route.path);
    }
    expect(staffPaths).not.toContain('/account/login');
    expect(staffPaths).not.toContain('/404');
  });

  it('reuses the preview staff routes instead of adding a second staff page', () => {
    const home = site.routes.filter((route) => route.path === '/' && route.customer === STAFF_CUSTOMER);
    expect(home.map((route) => route.name)).toEqual(['home-staff']);
  });

  it('adds a page for each menu link the fixtures have no content for', () => {
    for (const placeholder of PLACEHOLDER_PAGES) {
      const route = site.routes.find((candidate) => candidate.path === placeholder.path && !candidate.customer);
      expect(route?.template).toBe('page');
      const page = site.fixtures.pages.get(route?.page ?? '');
      expect(page?.title).toBe(placeholder.title);
      expect(page?.content).toContain('nothing on it yet');
      expect(page?.content).not.toMatch(/demo/i);
    }
  });

  it('does not change the fixtures it was given', () => {
    expect(fixtures.pages.size).toBeLessThan(site.fixtures.pages.size);
    expect([...fixtures.pages.keys()].some((handle) => handle.startsWith('demo-'))).toBe(false);
  });
});
