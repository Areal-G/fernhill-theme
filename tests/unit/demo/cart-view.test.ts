// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createCartStore, STORAGE_KEY } from '../../../tools/demo/browser/cart-store.js';
import { bagLabel, headerSectionHtml, renderCartSection, setBagCount } from '../../../tools/demo/browser/cart-view.js';
import { bagLabels, buildCartData } from '../../../tools/demo/cart-data.ts';
import { STAFF_CUSTOMER, type View } from '../../../tools/demo/routes.ts';
import type { Fixtures } from '../../../tools/preview/fixtures/load.ts';
import type { CartFixture } from '../../../tools/preview/fixtures/schema.ts';
import { renderRoutePage } from '../../../tools/preview/render-page.ts';
import { loadTheme } from '../../../tools/preview/theme.ts';
import { catalog, fixtures, memoryStorage, staffLimit, variantId } from './support/catalog.ts';

// The demo draws the bag from pieces the build renders with the theme's Liquid. These tests render whole
// bags with the Liquid and check the demo draws the same markup for them.

const theme = loadTheme();
const data = await buildCartData(fixtures, theme);
const labels = bagLabels(theme);
const SECTION = data.view.sectionId;

/** Markup as the browser reads it, with whitespace runs collapsed and line keys (opaque ids) blanked. */
function normalize(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.innerHTML
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/data-key="[^"]*"/g, 'data-key=""')
    .trim();
}

async function liquidPage(cart: CartFixture, view: View) {
  const withCart: Fixtures = { ...fixtures, carts: new Map([...fixtures.carts, ['under-test', cart]]) };
  const route = {
    name: 'under-test',
    template: 'cart',
    path: '/cart',
    customer: view === 'staff' ? STAFF_CUSTOMER : null,
    cart: 'under-test',
  };
  return renderRoutePage(route, withCart, theme);
}

function demoBag(cart: CartFixture, view: View) {
  const lines = cart.items.map((item) => ({
    variant_id: variantId(item.product, item.options),
    quantity: item.quantity,
  }));
  return createCartStore({
    catalog,
    storage: memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, lines }) }),
    seed: [],
    currency: 'USD',
    limit: view === 'staff' ? staffLimit : null,
  });
}

const bags: [string, CartFixture][] = [
  ...[...fixtures.carts].filter(([name]) => name !== 'demo-every-variant'),
  [
    'over the free-shipping line, many of one item',
    {
      note: '',
      items: [
        { product: 'gyuto-knife-21-cm', options: [], quantity: 2 },
        { product: 'kitchen-towel-3-pack', options: [], quantity: 12 },
        { product: 'classic-chef-jacket', options: ['White', 'XL'], quantity: 1 },
      ],
    },
  ],
  [
    'more than the allowance',
    {
      note: '',
      items: [
        { product: 'cast-iron-pan-26-cm', options: [], quantity: 3 },
        { product: 'staff-chef-jacket', options: ['White', 'M'], quantity: 2 },
      ],
    },
  ],
];

describe('the demo bag section', () => {
  for (const view of ['shopper', 'staff'] as const) {
    for (const [name, cart] of bags) {
      it(`draws the same markup as the Liquid: ${name}, ${view}`, async () => {
        const liquid = (await liquidPage(cart, view)).sections.get(SECTION) ?? '';
        const demo = renderCartSection(demoBag(cart, view).cart(), data.view, view);
        expect(normalize(demo)).toBe(normalize(liquid));
      });
    }
  }

  it('shows the Staff Store app block to staff only', () => {
    const cart = fixtures.carts.get('default');
    if (!cart) throw new Error('No default cart');
    expect(renderCartSection(demoBag(cart, 'staff').cart(), data.view, 'staff')).toContain('app-allowance--cart');
    expect(renderCartSection(demoBag(cart, 'shopper').cart(), data.view, 'shopper')).not.toContain('app-allowance');
  });
});

describe('the header bag link', () => {
  async function header(cart: string): Promise<Element> {
    const page = await renderRoutePage({ name: 'under-test', template: 'cart', path: '/cart', cart }, fixtures, theme);
    const html = [...page.sections.values()].find((section) => section.includes('data-cart-bag')) ?? '';
    const template = document.createElement('template');
    template.innerHTML = html;
    const section = template.content.firstElementChild;
    if (!section) throw new Error('No header section');
    return section;
  }

  it('draws the count as the header does, from an empty bag to many items', async () => {
    const fromEmpty = await header('empty');
    for (const [cart, count] of [
      ['empty', 0],
      ['one-cap', 1],
      ['staff-bag', 5],
    ] as const) {
      expect(normalize(headerSectionHtml(fromEmpty, count, labels)), cart).toBe(
        normalize((await header(cart)).outerHTML),
      );
    }
    const fromFull = await header('staff-bag');
    expect(normalize(headerSectionHtml(fromFull, 0, labels))).toBe(normalize((await header('empty')).outerHTML));
  });

  it('leaves the page’s own header alone when drawing a copy', async () => {
    const section = await header('one-cap');
    headerSectionHtml(section, 7, labels);
    expect(section.querySelector('[data-cart-bag]')?.getAttribute('aria-label')).toBe('Bag, 1 item');
  });

  it('labels the link with the locale’s plural forms', () => {
    expect([0, 1, 2].map((count) => bagLabel(count, labels))).toEqual(['Bag, empty', 'Bag, 1 item', 'Bag, 2 items']);
    expect(bagLabel(0, { one: '{{ count }} item', other: '{{ count }} items' })).toBe('0 items');
  });

  it('updates a link in place', () => {
    const link = document.createElement('a');
    link.innerHTML = '<svg></svg>';
    setBagCount(link, 3, labels);
    expect(link.outerHTML).toBe(
      '<a aria-label="Bag, 3 items"><svg></svg><span class="header__bag-count" aria-hidden="true" data-cart-count="">3</span></a>',
    );
    setBagCount(link, 0, labels);
    expect(link.querySelector('[data-cart-count]')).toBeNull();
  });
});
