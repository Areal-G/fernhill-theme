import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../../tools/preview/fixtures/load.ts';
import { renderRoute, renderRoutePage, type Theme } from '../../../tools/preview/render-page.ts';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { MINI_THEME } from '../support/engine.ts';

const fixtures = loadFixtures();
const theme: Theme = { root: MINI_THEME, translations: {} };
const product: Route = {
  name: 'product',
  template: 'product',
  path: '/products/classic-chef-jacket',
  product: 'classic-chef-jacket',
};

describe('renderRoute', () => {
  it('renders template sections in order inside the layout', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html).toContain('<title>Classic chef jacket</title>');
    expect(html.indexOf('template--product__main')).toBeLessThan(html.indexOf('template--product__related'));
    expect(html).not.toContain('template--product__off');
  });

  it('wraps sections with the schema tag and class', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html).toContain(
      '<section id="shopify-section-template--product__main" class="shopify-section product-section">',
    );
  });

  it('renders section groups with group classes', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html).toContain('<!-- BEGIN sections: header-group -->');
    expect(html).toContain(
      '<header id="shopify-section-sections--header-group__bar" class="shopify-section shopify-section-group-header-group">',
    );
  });

  it('resolves settings to objects and fills defaults', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html).toMatch(/Featured\|Workwear\|\/images\/hero\.jpg\|2/);
    expect(html).toContain('<h2>Details</h2>');
    expect(html).toContain('<p>Fernhill</p>');
  });

  it('skips disabled blocks', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html.match(/<h2>Details<\/h2>/g)).toHaveLength(1);
  });

  it('renders app blocks from the stubs for staff only', async () => {
    const signedOut = await renderRoute(product, fixtures, theme);
    expect(signedOut).toContain('class="shopify-block shopify-app-block"></div>');
    const staff = await renderRoute({ ...product, customer: 'staff' }, fixtures, theme);
    expect(staff).toContain('Paid from your staff allowance');
    expect(staff).toContain('<strong>$177.00</strong> left this quarter');
    expect(staff.replace(/\s+/g, ' ')).toContain('up to 3 of this jacket per order');
  });

  it('fills the header slot with the app embed for staff', async () => {
    const signedOut = await renderRoute(product, fixtures, theme);
    expect(signedOut).toContain('<div data-app-slot="header"></div>');
    const staff = await renderRoute({ ...product, customer: 'staff' }, fixtures, theme);
    expect(staff).toMatch(/data-app-slot="header"><span class="app-allowance-pill">[\s\S]*\$177 to spend/);
  });

  it('keeps each section on its own, as the Section Rendering API sends it', async () => {
    const { html, sections } = await renderRoutePage({ ...product, customer: 'staff' }, fixtures, theme);
    expect([...sections.keys()]).toEqual(
      expect.arrayContaining(['template--product__main', 'template--product__related', 'sections--header-group__bar']),
    );
    const main = sections.get('template--product__main') ?? '';
    expect(main).toMatch(
      /^<section id="shopify-section-template--product__main" class="shopify-section product-section">/,
    );
    expect(main).toMatch(/<\/section>$/);
    expect(html).toContain(main);
    expect(sections.get('sections--header-group__bar')).toContain('$177 to spend');
  });

  it('uses the cart fixture named by the route', async () => {
    expect(await renderRoute(product, fixtures, theme)).toContain('data-cart="2"');
    expect(await renderRoute({ ...product, cart: 'staff-bag' }, fixtures, theme)).toContain('data-cart="5"');
  });

  it('adds the harness stylesheet and window.Shopify', async () => {
    const html = await renderRoute(product, fixtures, theme);
    expect(html).toContain('<link href="/harness/app-stubs.css"');
    expect(html).toContain('window.Shopify');
  });

  it('selects a variant by title', async () => {
    const html = await renderRoute({ ...product, variant: 'Black / L' }, fixtures, theme);
    expect(html).toContain('Classic chef jacket');
    await expect(renderRoute({ ...product, variant: 'Pink / L' }, fixtures, theme)).rejects.toThrow(
      'has no variant "Pink / L"',
    );
  });

  it('renders templates without a layout and in folders', async () => {
    const html = await renderRoute(
      { name: 'account', template: 'customers/account', path: '/account', customer: 'staff' },
      fixtures,
      theme,
    );
    expect(html.startsWith('<div id="shopify-section-template--customers-account__main"')).toBe(true);
    expect(html).toContain('Hi {{ x }}');
  });

  it("shows one of the customer's orders by name", async () => {
    const order: Route = {
      name: 'order',
      template: 'customers/account',
      path: '/account/orders/1042',
      customer: 'staff',
      order: '#1042',
    };
    await expect(renderRoute(order, fixtures, theme)).resolves.toContain('Hi {{ x }}');
    await expect(renderRoute({ ...order, order: '#9999' }, fixtures, theme)).rejects.toThrow(
      'the customer has no order "#9999"',
    );
    await expect(renderRoute({ ...order, customer: null }, fixtures, theme)).rejects.toThrow('no order "#1042"');
  });

  it('names what is missing', async () => {
    await expect(renderRoute({ ...product, template: 'nope' }, fixtures, theme)).rejects.toThrow(
      'templates/nope.json does not exist',
    );
    await expect(renderRoute({ ...product, product: 'ghost' }, fixtures, theme)).rejects.toThrow('no product "ghost"');
    await expect(renderRoute({ ...product, customer: 'boss' }, fixtures, theme)).rejects.toThrow(
      'No customer fixture "boss"',
    );
  });
});
