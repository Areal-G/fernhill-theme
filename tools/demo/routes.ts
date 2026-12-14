// The pages of the public demo. The preview's routes show one state each; the demo also needs a page for
// every product, collection, page and article in the fixtures, a staff version of every page a shopper can
// open, and a short page for the menu links the sample shop has no content for.
import type { Fixtures } from '../preview/fixtures/load.ts';
import type { PageFixture } from '../preview/fixtures/schema.ts';
import type { Route } from '../preview/routes/types.ts';

/** The customer fixture the demo signs in as when a visitor picks "Staff member". */
export const STAFF_CUSTOMER = 'staff';

export type View = 'shopper' | 'staff';

export function viewOf(route: Route): View {
  return route.customer === STAFF_CUSTOMER ? 'staff' : 'shopper';
}

/**
 * Menu and footer links the sample shop has no fixture for. Each gets a page built from the theme's page
 * template, so no link in the demo ends on "Page not found".
 */
export const PLACEHOLDER_PAGES: { path: string; title: string }[] = [
  { path: '/pages/trade-accounts', title: 'Trade accounts' },
  { path: '/pages/bulk-orders', title: 'Bulk orders' },
  { path: '/pages/embroidery', title: 'Embroidery' },
  { path: '/pages/contact', title: 'Contact' },
  { path: '/pages/accessibility', title: 'Accessibility' },
  { path: '/policies/privacy-policy', title: 'Privacy policy' },
  { path: '/policies/refund-policy', title: 'Refund policy' },
  { path: '/policies/terms-of-service', title: 'Terms of service' },
  { path: '/products/gift-card', title: 'Gift cards' },
];

const PLACEHOLDER_CONTENT =
  '<p>This page is in the shop’s menu, but it has nothing on it yet.</p>' +
  '<p>See <a href="/collections/workwear">the workwear</a>, or <a href="/pages/for-teams">how staff stores work</a>.</p>';

/** Templates that only make sense for one kind of visitor, so they get no staff version. */
function hasStaffVersion(route: Route): boolean {
  return !route.template.startsWith('customers/') && route.template !== '404';
}

function queryKey(route: Route): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  query.sort();
  return `${route.path}?${query.toString()}`;
}

function handleOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function withSuffix(template: string, suffix: string | null): string {
  return suffix ? `${template}.${suffix}` : template;
}

export interface DemoSite {
  routes: Route[];
  /** The fixtures with the placeholder pages added. */
  fixtures: Fixtures;
}

/** Builds the demo's route list from the preview's routes and the fixtures. */
export function demoSite(previewRoutes: Route[], fixtures: Fixtures): DemoSite {
  if (!fixtures.customers.has(STAFF_CUSTOMER))
    throw new Error(`The demo needs fixtures/customers/${STAFF_CUSTOMER}.json`);
  const routes = [...previewRoutes];
  const covered = new Set(routes.map((route) => route.path));
  const add = (route: Route) => {
    if (covered.has(route.path)) return;
    covered.add(route.path);
    routes.push(route);
  };

  for (const [handle, product] of fixtures.products) {
    const template = withSuffix('product', product.template_suffix);
    add({ name: `product-${handle}`, template, path: `/products/${handle}`, product: handle, cart: 'empty' });
  }
  for (const [handle, collection] of fixtures.collections) {
    const template = withSuffix('collection', collection.template_suffix);
    add({ name: `collection-${handle}`, template, path: `/collections/${handle}`, collection: handle, cart: 'empty' });
  }
  for (const [handle, page] of fixtures.pages) {
    const template = withSuffix('page', page.template_suffix);
    add({ name: `page-${handle}`, template, path: `/pages/${handle}`, page: handle, cart: 'empty' });
  }
  for (const [blogHandle, blog] of fixtures.blogs) {
    add({
      name: `blog-${blogHandle}`,
      template: 'blog',
      path: `/blogs/${blogHandle}`,
      blog: blogHandle,
      cart: 'empty',
    });
    for (const article of blog.articles) {
      add({
        name: `article-${article.handle}`,
        template: 'article',
        path: `/blogs/${blogHandle}/${article.handle}`,
        article: `${blogHandle}/${article.handle}`,
        cart: 'empty',
      });
    }
  }

  const pages = new Map(fixtures.pages);
  let nextPageId = Math.max(0, ...[...pages.values()].map((page) => page.id)) + 1;
  for (const placeholder of PLACEHOLDER_PAGES) {
    if (covered.has(placeholder.path)) throw new Error(`${placeholder.path} has content now: drop its placeholder`);
    const handle = `demo-${handleOf(placeholder.path)}`;
    const page: PageFixture = {
      id: nextPageId,
      handle,
      title: placeholder.title,
      content: PLACEHOLDER_CONTENT,
      template_suffix: null,
    };
    nextPageId += 1;
    pages.set(handle, page);
    add({ name: `placeholder-${handleOf(placeholder.path)}`, template: 'page', path: placeholder.path, page: handle });
  }

  const staffPages = new Set(routes.filter((route) => viewOf(route) === 'staff').map(queryKey));
  for (const route of [...routes]) {
    if (viewOf(route) === 'staff' || !hasStaffVersion(route) || staffPages.has(queryKey(route))) continue;
    staffPages.add(queryKey(route));
    routes.push({ ...route, name: `${route.name}-as-staff`, customer: STAFF_CUSTOMER });
  }

  return { routes, fixtures: { ...fixtures, pages } };
}
