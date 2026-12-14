// @vitest-environment happy-dom
// The bag markup links the theme's stylesheets; happy-dom skips loading them without an error.
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readConfig, startCartShim, type DemoConfig } from '../../../tools/demo/browser/cart-shim.js';
import { STORAGE_KEY } from '../../../tools/demo/browser/cart-store.js';
import { bagLabels, buildCartData, seedLines } from '../../../tools/demo/cart-data.ts';
import { loadTheme } from '../../../tools/preview/theme.ts';
import { mount } from '../assets/support/mount.ts';
import { CAP, fixtures, JACKET, SCARF } from './support/catalog.ts';

const theme = loadTheme();
const data = await buildCartData(fixtures, theme);
const SECTION = data.view.sectionId;
const HEADER = 'sections--header-group__header';
const config: DemoConfig = {
  view: 'staff',
  cookie: 'fernhill_demo_staff',
  cartSectionId: SECTION,
  cartDataUrl: '/_demo/cart.json',
  pagesUrl: '/_demo/pages.json',
  seed: seedLines(fixtures),
  bagLabels: bagLabels(theme),
};
const pages = [
  {
    name: 'collection',
    path: '/collections/workwear',
    query: '',
    view: 'shopper',
    file: '/_/collection.html',
    sections: { main: '/_/sections/collection/main.html' },
  },
];

const nativeFetch = vi.fn<typeof fetch>((input) => {
  const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
  const files: Record<string, string> = {
    '/_demo/cart.json': JSON.stringify(data),
    '/_demo/pages.json': JSON.stringify(pages),
    '/_/sections/collection/main.html': '<section id="shopify-section-main">Workwear</section>',
    '/elsewhere': 'passed through',
  };
  const body = files[url.pathname];
  return Promise.resolve(body === undefined ? new Response('Not found', { status: 404 }) : new Response(body));
});

function page(withBag: boolean) {
  mount(`
    <script type="application/json" id="DemoConfig">${JSON.stringify(config)}</script>
    <div id="shopify-section-${HEADER}">
      <a href="/cart" aria-label="Bag, 2 items" data-cart-bag><svg></svg><span data-cart-count>2</span></a>
    </div>
    ${withBag ? `<section id="shopify-section-${SECTION}"><p>The page's sample bag</p></section>` : ''}
  `);
}

const bagLink = () => document.querySelector('[data-cart-bag]');

beforeEach(() => {
  window.history.replaceState(null, '', '/cart');
  localStorage.clear();
  document.documentElement.setAttribute('data-demo-pending', '');
  window.fetch = nativeFetch;
  nativeFetch.mockClear();
});

afterEach(() => {
  window.fetch = nativeFetch;
});

describe('startCartShim', () => {
  it('reads its settings from the page', () => {
    page(false);
    expect(readConfig(document)).toEqual(config);
  });

  it('shows the stored bag’s count in the header without loading anything', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, lines: [{ variant_id: SCARF, quantity: 7 }] }));
    page(false);
    const { ready } = startCartShim(window, config);
    expect(bagLink()?.getAttribute('aria-label')).toBe('Bag, 7 items');
    await ready;
    expect(nativeFetch).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute('data-demo-pending')).toBe(false);
  });

  it('draws the stored bag over the page’s sample bag, then shows the page', async () => {
    page(true);
    const { ready } = startCartShim(window, config);
    expect(document.documentElement.hasAttribute('data-demo-pending')).toBe(true);
    await ready;
    const lines = [...document.querySelectorAll('[data-line]')].map((line) =>
      line.textContent.includes('Line cook cap'),
    );
    expect(lines).toEqual([true, false]);
    expect(document.body.textContent).not.toContain('sample bag');
    expect(document.documentElement.hasAttribute('data-demo-pending')).toBe(false);
  });

  it('shows the page even when the bag data cannot load', async () => {
    page(true);
    const failing = vi.fn<typeof fetch>(() => Promise.resolve(new Response('', { status: 500 })));
    window.fetch = failing;
    await startCartShim(window, config).ready.catch(() => undefined);
    expect(document.documentElement.hasAttribute('data-demo-pending')).toBe(false);
  });

  it('answers the theme’s cart requests and keeps the change for the next page', async () => {
    page(false);
    startCartShim(window, config);
    const response = await fetch('/cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ id: JACKET, quantity: 1 }], sections: HEADER }),
    });
    const body = (await response.json()) as { sections: Record<string, string> };
    expect(response.status).toBe(200);
    expect(body.sections[HEADER]).toContain('aria-label="Bag, 5 items"');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      version: 1,
      lines: [
        { variant_id: JACKET, quantity: 1 },
        { variant_id: CAP, quantity: 3 },
        { variant_id: SCARF, quantity: 1 },
      ],
    });
  });

  it('applies the staff limit on staff pages', async () => {
    page(false);
    startCartShim(window, config);
    const response = await fetch('/cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ line: 1, quantity: 4 }),
    });
    expect(response.status).toBe(422);
  });

  it('draws the bag section for a cart request that asks for it', async () => {
    page(true);
    await startCartShim(window, config).ready;
    const response = await fetch('/cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ line: 2, quantity: 0, sections: [SECTION, HEADER] }),
    });
    const body = (await response.json()) as { sections: Record<string, string> };
    expect(body.sections[SECTION]).toContain('$54.00');
    expect(body.sections[SECTION]).not.toContain('Wool scarf');
    expect(body.sections[HEADER]).toContain('Bag, 3 items');
  });

  it('answers ?section_id= from the rendered section files', async () => {
    page(false);
    startCartShim(window, config);
    const response = await fetch('/collections/workwear?section_id=main');
    expect(await response.text()).toBe('<section id="shopify-section-main">Workwear</section>');
    expect((await fetch('/collections/workwear?section_id=nope')).status).toBe(404);
  });

  it('lets every other request through untouched', async () => {
    page(false);
    startCartShim(window, config);
    expect(await (await fetch('/elsewhere')).text()).toBe('passed through');
    expect((await fetch('/recommendations/products?section_id=x')).status).toBe(404);
  });
});
