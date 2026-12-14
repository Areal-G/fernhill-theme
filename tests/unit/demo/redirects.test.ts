import { describe, expect, it } from 'vitest';
import {
  ALIASES,
  demoRedirects,
  formatRedirects,
  parseRedirects,
  resolve,
  STAFF_COOKIE,
  type DemoPage,
  type RedirectRule,
} from '../../../tools/demo/redirects.ts';

const page = (name: string, path: string, view: DemoPage['view'], query = ''): DemoPage => ({
  name,
  path,
  query,
  file: `/_/${name}.html`,
  view,
});

const pages = [
  page('home', '/', 'shopper'),
  page('home-staff', '/', 'staff'),
  page('collection', '/collections/workwear', 'shopper'),
  page('collection-page-2', '/collections/workwear', 'shopper', 'page=2'),
  page('cart-over-limit', '/cart', 'staff'),
  page('cart', '/cart', 'staff'),
  page('cart-empty', '/cart', 'shopper'),
  page('login', '/account/login', 'shopper'),
  page('account', '/account', 'staff'),
  page('404', '/404', 'shopper'),
];

const rules = demoRedirects(pages, '/_/404.html');
const files = new Set(pages.map((entry) => entry.file));
const exists = (file: string) => files.has(file);
const as = (view: 'shopper' | 'staff') => (view === 'staff' ? [STAFF_COOKIE] : []);
const open = (path: string, view: 'shopper' | 'staff' = 'shopper') => resolve(rules, path, as(view), exists);

describe('demoRedirects', () => {
  it('sends each storefront path to the shopper page, and to the staff page with the staff cookie', () => {
    expect(open('/')).toEqual({ kind: 'file', file: '/_/home.html', status: 200 });
    expect(open('/', 'staff')).toEqual({ kind: 'file', file: '/_/home-staff.html', status: 200 });
  });

  it('picks the page without a query when several share a path', () => {
    expect(open('/collections/workwear')).toMatchObject({ file: '/_/collection.html' });
    expect(open('/cart', 'staff')).toMatchObject({ file: '/_/cart-over-limit.html' });
    expect(open('/cart')).toMatchObject({ file: '/_/cart-empty.html' });
  });

  it('keeps the shopper page for staff when a path has no staff page', () => {
    expect(open('/collections/workwear', 'staff')).toMatchObject({ file: '/_/collection.html' });
  });

  it('sends shoppers to sign in for pages only staff have', () => {
    expect(open('/account')).toEqual({ kind: 'redirect', location: '/account/login', status: 302 });
    expect(open('/account', 'staff')).toMatchObject({ file: '/_/account.html' });
  });

  it('skips the sign-in page for staff, as Shopify does for a signed-in customer', () => {
    expect(open('/account/login')).toMatchObject({ file: '/_/login.html' });
    expect(open('/account/login', 'staff')).toEqual({ kind: 'redirect', location: '/account', status: 302 });
  });

  it('opens any page by its route name under /_/', () => {
    expect(open('/_/home-staff')).toMatchObject({ file: '/_/home-staff.html' });
    expect(open('/_/cart')).toMatchObject({ file: '/_/cart.html' });
  });

  it('redirects the paths Shopify redirects', () => {
    for (const alias of ALIASES)
      expect(open(alias.from)).toEqual({ kind: 'redirect', location: alias.to, status: 302 });
  });

  it('answers unknown paths with the 404 page and a 404 status', () => {
    expect(open('/products/unknown')).toEqual({ kind: 'file', file: '/_/404.html', status: 404 });
  });

  it('forces every page rule, so a file of the same name never shadows it', () => {
    const shadowed = resolve(rules, '/cart', [], (file) => file === '/cart' || exists(file));
    expect(shadowed).toMatchObject({ file: '/_/cart-empty.html' });
    expect(rules.filter((rule) => !rule.force).map((rule) => rule.from)).toEqual(['/*']);
  });
});

describe('resolve', () => {
  const rule = (from: string, to: string, status: RedirectRule['status'], force = true, cookies: string[] = []) => ({
    from,
    to,
    status,
    force,
    cookies,
  });

  it('serves a file at the path before a rule that is not forced', () => {
    const fallback = [rule('/*', '/404.html', 404, false)];
    const here = (file: string) => file === '/assets/base.css' || file === '/404.html';
    expect(resolve(fallback, '/assets/base.css', [], here)).toEqual({
      kind: 'file',
      file: '/assets/base.css',
      status: 200,
    });
    expect(resolve(fallback, '/missing.css', [], here)).toEqual({ kind: 'file', file: '/404.html', status: 404 });
  });

  it('matches with or without a trailing slash', () => {
    const one = [rule('/pages/repairs', '/repairs.html', 200)];
    const here = (file: string) => file === '/repairs.html';
    expect(resolve(one, '/pages/repairs/', [], here)).toMatchObject({ file: '/repairs.html' });
  });

  it('fills :placeholders and :splat', () => {
    const list = [rule('/blog/:handle', '/posts/:handle.html', 200), rule('/old/*', '/new/:splat', 301)];
    expect(resolve(list, '/blog/hello', [], () => true)).toMatchObject({ file: '/posts/hello.html' });
    expect(resolve(list, '/old/a/b', [], () => true)).toEqual({ kind: 'redirect', location: '/new/a/b', status: 301 });
  });

  it('matches cookie names in any case, whatever their value', () => {
    const list = [rule('/', '/staff.html', 200, true, ['Fernhill_Demo_Staff']), rule('/', '/home.html', 200)];
    expect(resolve(list, '/', ['fernhill_demo_staff'], () => true)).toMatchObject({ file: '/staff.html' });
    expect(resolve(list, '/', ['other'], () => true)).toMatchObject({ file: '/home.html' });
  });

  it('finds nothing when a rewrite points at a missing file', () => {
    expect(resolve([rule('/', '/gone.html', 200)], '/', [], () => false)).toEqual({ kind: 'missing' });
  });
});

describe('formatRedirects and parseRedirects', () => {
  it('read back the rules they wrote', () => {
    const text = formatRedirects(rules);
    expect(text.startsWith('# ')).toBe(true);
    expect(parseRedirects(text)).toEqual(rules);
  });

  it('writes Netlify syntax: force with !, conditions after the status', () => {
    const text = formatRedirects(rules);
    expect(text).toMatch(/^\/\s+\/_\/home-staff\.html\s+200!\s+Cookie=fernhill_demo_staff$/m);
    expect(text).toMatch(/^\/\*\s+\/_\/404\.html\s+404$/m);
  });

  it('refuses the parts of the format the demo does not use', () => {
    expect(() => parseRedirects('/store id=:id /blog/:id 301')).toThrow(/line 1/);
    expect(() => parseRedirects('/a /b 200 Country=us')).toThrow(/unsupported condition/);
    expect(() => parseRedirects('/a /b 418')).toThrow(/unsupported status/);
  });

  it('reads a rule without a status as a 301', () => {
    expect(parseRedirects('/a /b')).toEqual([{ from: '/a', to: '/b', status: 301, force: false, cookies: [] }]);
  });
});
