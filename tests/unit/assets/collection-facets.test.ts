// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../assets/collection-facets.js';

interface FacetsElement extends HTMLElement {
  render(url: string): Promise<void>;
}

interface FacetsClass {
  searchParams(data: FormData): URLSearchParams;
  pageUrl(pathname: string, params: URLSearchParams): string;
  sectionUrl(url: string, sectionId: string): string;
}

const SECTION_ID = 'template--collection__main';

function facetsClass(): FacetsClass {
  const constructor = customElements.get('collection-facets');
  if (!constructor) throw new Error('collection-facets is not defined');
  return constructor as unknown as FacetsClass;
}

/** The section's markup, as Shopify would render it for a given state. */
function section({ jacket = false, count = 48, page = 1 } = {}) {
  return `
    <collection-facets data-section-id="${SECTION_ID}">
      <form id="Form" action="/collections/workwear" method="get">
        <div data-facets-region="filters">
          <details id="Group-1" open>
            <summary>Product type</summary>
            <input id="Jacket" type="checkbox" name="filter.p.product_type" value="Jacket"${jacket ? ' checked' : ''}>
            <input id="Apron" type="checkbox" name="filter.p.product_type" value="Apron">
          </details>
          <details id="Group-2" open>
            <summary>Price</summary>
            <input id="Min" type="number" name="filter.v.price.gte" value="">
            <input id="Max" type="number" name="filter.v.price.lte" value="">
          </details>
        </div>
        <select id="Sort" name="sort_by"><option value="best-selling">Best</option><option value="price-ascending">Price</option></select>
      </form>
      <p data-facets-region="count" role="status">${count} products</p>
      <div data-facets-region="results">
        <h2 id="Heading" tabindex="-1" data-facets-focus>Products</h2>
        <p class="page">Page ${page}</p>
        <a id="Next" href="/collections/workwear?page=${page + 1}" data-facets-link>Next</a>
      </div>
    </collection-facets>`;
}

function mount() {
  const template = document.createElement('template');
  template.innerHTML = section();
  document.body.replaceChildren(template.content.cloneNode(true));
  const element = document.querySelector<FacetsElement>('collection-facets');
  if (!element) throw new Error('Fixture markup is incomplete');
  return element;
}

function response(html: string, status = 200) {
  return new Response(`<div id="shopify-section-${SECTION_ID}" class="shopify-section">${html}</div>`, { status });
}

/** A fetch whose answers the test releases one at a time, in any order. */
function controlledFetch() {
  const calls: { url: string; signal: AbortSignal | undefined; resolve: (value: Response) => void }[] = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    return new Promise<Response>((resolve, reject) => {
      const signal = init?.signal ?? undefined;
      signal?.addEventListener('abort', () => {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      calls.push({ url, signal, resolve });
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function check(id: string) {
  const box = document.getElementById(id);
  if (!(box instanceof HTMLInputElement)) throw new Error(`No checkbox ${id}`);
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('collection-facets URL building', () => {
  it('keeps every chosen value, in form order', () => {
    const data = new FormData();
    data.append('filter.p.product_type', 'Jacket');
    data.append('filter.p.product_type', 'Apron');
    data.append('sort_by', 'price-ascending');
    expect(facetsClass().searchParams(data).toString()).toBe(
      'filter.p.product_type=Jacket&filter.p.product_type=Apron&sort_by=price-ascending',
    );
  });

  it('drops empty price boxes and the page number, and trims values', () => {
    const data = new FormData();
    data.append('filter.v.price.gte', '');
    data.append('filter.v.price.lte', ' 80 ');
    data.append('page', '3');
    expect(facetsClass().searchParams(data).toString()).toBe('filter.v.price.lte=80');
  });

  it('encodes values with spaces and symbols', () => {
    const data = new FormData();
    data.append('filter.v.option.colour', 'Washed grey & navy');
    expect(facetsClass().searchParams(data).toString()).toBe('filter.v.option.colour=Washed+grey+%26+navy');
  });

  it('leaves the query off when nothing is chosen', () => {
    expect(facetsClass().pageUrl('/collections/workwear', new URLSearchParams())).toBe('/collections/workwear');
    expect(facetsClass().pageUrl('/collections/workwear', new URLSearchParams('sort_by=title-ascending'))).toBe(
      '/collections/workwear?sort_by=title-ascending',
    );
  });

  it('asks the Section Rendering API for one section, keeping the query', () => {
    const facets = facetsClass();
    expect(facets.sectionUrl('/collections/workwear', 'main')).toBe('/collections/workwear?section_id=main');
    expect(facets.sectionUrl('/collections/workwear?page=2&section_id=old', 'main')).toBe(
      '/collections/workwear?page=2&section_id=main',
    );
  });
});

describe('collection-facets', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/collections/workwear');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('marks itself enhanced so the no-JavaScript buttons can hide', () => {
    expect(mount().hasAttribute('data-enhanced')).toBe(true);
  });

  it('updates the URL and fetches the section when a filter changes', async () => {
    const calls = controlledFetch();
    mount();
    check('Jacket');
    expect(window.location.pathname + window.location.search).toBe(
      '/collections/workwear?filter.p.product_type=Jacket&sort_by=best-selling',
    );
    expect(calls[0]?.url).toBe(
      `/collections/workwear?filter.p.product_type=Jacket&sort_by=best-selling&section_id=${SECTION_ID}`,
    );
    calls[0]?.resolve(response(section({ jacket: true, count: 14 })));
    await flush();
    expect(document.querySelector('[data-facets-region="count"]')?.textContent).toBe('14 products');
  });

  it('changes the URL when the sort changes', () => {
    controlledFetch();
    mount();
    const select = document.getElementById('Sort');
    if (!(select instanceof HTMLSelectElement)) throw new Error('No sort select');
    select.value = 'price-ascending';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(window.location.search).toBe('?sort_by=price-ascending');
  });

  it('applies the form on submit instead of reloading the page', () => {
    const calls = controlledFetch();
    mount();
    const form = document.getElementById('Form');
    if (!(form instanceof HTMLFormElement)) throw new Error('No form');
    const max = document.getElementById('Max');
    if (max instanceof HTMLInputElement) max.value = '80';
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(calls[0]?.url).toContain('filter.v.price.lte=80');
  });

  it('aborts a stale request so an older answer never replaces a newer one', async () => {
    const calls = controlledFetch();
    mount();
    check('Jacket');
    check('Apron');
    expect(calls).toHaveLength(2);
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(calls[1]?.signal?.aborted).toBe(false);
    calls[1]?.resolve(response(section({ count: 25 })));
    calls[0]?.resolve(response(section({ count: 14 })));
    await flush();
    expect(document.querySelector('[data-facets-region="count"]')?.textContent).toBe('25 products');
    expect(document.querySelector('[data-facets-region="results"]')?.getAttribute('aria-busy')).toBe('false');
  });

  it('marks the results busy while loading', () => {
    controlledFetch();
    mount();
    check('Jacket');
    expect(document.querySelector('[data-facets-region="results"]')?.getAttribute('aria-busy')).toBe('true');
  });

  it('returns focus to the same field after the swap', async () => {
    const calls = controlledFetch();
    mount();
    document.getElementById('Jacket')?.focus();
    check('Jacket');
    calls[0]?.resolve(response(section({ jacket: true })));
    await flush();
    const focused = document.activeElement;
    expect(focused?.id).toBe('Jacket');
    expect(focused).toBeInstanceOf(HTMLInputElement);
    expect((focused as HTMLInputElement).checked).toBe(true);
  });

  it('moves focus to the results heading when the focused link is gone', async () => {
    const calls = controlledFetch();
    mount();
    const next = document.getElementById('Next');
    next?.focus();
    next?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(window.location.search).toBe('?page=2');
    calls[0]?.resolve(response(section({ page: 2 }).replace('id="Next"', 'id="Next-2"')));
    await flush();
    expect(document.activeElement?.id).toBe('Heading');
    expect(document.querySelector('.page')?.textContent).toBe('Page 2');
  });

  it('leaves focus alone when it was outside the section', async () => {
    const calls = controlledFetch();
    mount();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    check('Apron');
    calls[0]?.resolve(response(section()));
    await flush();
    expect(document.activeElement).toBe(outside);
  });

  it('keeps filter groups closed that the shopper closed', async () => {
    const calls = controlledFetch();
    mount();
    const group = document.getElementById('Group-2');
    if (group instanceof HTMLDetailsElement) group.open = false;
    check('Jacket');
    calls[0]?.resolve(response(section({ jacket: true })));
    await flush();
    expect((document.getElementById('Group-2') as HTMLDetailsElement).open).toBe(false);
    expect((document.getElementById('Group-1') as HTMLDetailsElement).open).toBe(true);
  });

  it('lets modified clicks open links normally', () => {
    const calls = controlledFetch();
    mount();
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    document.getElementById('Next')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('loads the page normally when the section request fails', async () => {
    const calls = controlledFetch();
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    mount();
    check('Jacket');
    calls[0]?.resolve(new Response('Server error', { status: 500 }));
    await flush();
    expect(assign).toHaveBeenCalledWith('/collections/workwear?filter.p.product_type=Jacket&sort_by=best-selling');
  });

  it('renders the state of the URL on back and forward', async () => {
    const calls = controlledFetch();
    mount();
    window.history.replaceState(null, '', '/collections/workwear?page=3');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(calls[0]?.url).toBe(`/collections/workwear?page=3&section_id=${SECTION_ID}`);
    calls[0]?.resolve(response(section({ page: 3 })));
    await flush();
    expect(document.querySelector('.page')?.textContent).toBe('Page 3');
  });
});
