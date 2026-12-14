// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../assets/product-recommendations.js';
import { mount } from './support/mount.ts';

const URL =
  '/recommendations/products?section_id=template--product__related&product_id=101&limit=4&intent=complementary';

function section(inner: string) {
  return `<div id="shopify-section-template--product__related"><product-recommendations data-url="${URL}">${inner}</product-recommendations></div>`;
}

const handPicked = '<h2>Wear it with</h2><ul><li data-recommendation>Waxed bib apron</li></ul>';

/** Runs the IntersectionObserver callback at once, as if the section were on screen. */
class VisibleObserver {
  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
  disconnect() {
    return undefined;
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function load(respond: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(respond);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('IntersectionObserver', VisibleObserver);
  const root = mount(section(handPicked));
  return { root, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('product-recommendations', () => {
  it("swaps in Shopify's picks when the section comes into view", async () => {
    const { root, fetchMock } = load(() =>
      Promise.resolve(
        new Response(section('<h2>Wear it with</h2><ul><li data-recommendation>Line cook cap</li></ul>'), {
          status: 200,
        }),
      ),
    );
    await settle();
    expect(fetchMock).toHaveBeenCalledWith(URL);
    expect(root.querySelector('li')?.textContent).toBe('Line cook cap');
  });

  it('keeps the hand-picked products when Shopify has no picks', async () => {
    const { root } = load(() => Promise.resolve(new Response(section(''), { status: 200 })));
    await settle();
    expect(root.querySelector('li')?.textContent).toBe('Waxed bib apron');
  });

  it('keeps the hand-picked products when the request fails', async () => {
    const failed = load(() => Promise.resolve(new Response('Not found', { status: 404 })));
    await settle();
    expect(failed.root.querySelector('li')?.textContent).toBe('Waxed bib apron');

    const offline = load(() => Promise.reject(new TypeError('Failed to fetch')));
    await settle();
    expect(offline.root.querySelector('li')?.textContent).toBe('Waxed bib apron');
  });

  it('waits until the section is near the screen', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {
          return undefined;
        }
        disconnect() {
          return undefined;
        }
      },
    );
    mount(section(handPicked));
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
