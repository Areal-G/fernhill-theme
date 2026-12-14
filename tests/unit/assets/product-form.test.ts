// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CartError } from '../../../assets/cart-client.js';
import { errorMessage } from '../../../assets/product-form.js';
import { mount } from './support/mount.ts';

const HEADER_ID = 'sections--header-group__header';

const header = (count: number) => `
  <header id="shopify-section-${HEADER_ID}" class="shopify-section section-header">
    <a href="/cart" class="header__bag" aria-label="Bag, ${String(count)} items">${String(count)}</a>
  </header>`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function page() {
  const root = mount(`
    ${header(2)}
    <section data-product>
      <product-form
        data-cart-add-url="/cart/add"
        data-label-added="Classic chef jacket is in your bag."
        data-error-network="We couldn't reach the shop."
        data-error-server="Something went wrong on our side."
      >
        <form id="ProductForm" action="/cart/add" method="post">
          <input type="hidden" name="id" value="101003">
          <input type="number" name="quantity" value="2">
          <button type="submit" data-add-button>Add to bag</button>
          <p data-form-error hidden><span data-form-error-text></span></p>
        </form>
      </product-form>
      <div><p data-form-error hidden><span data-form-error-text></span></p>
      <button type="submit" form="ProductForm" data-add-button>Add to bag</button></div>
      <p role="status" data-form-status></p>
    </section>`);
  const form = root.querySelector('form');
  const [main, sticky] = root.querySelectorAll<HTMLButtonElement>('[data-add-button]');
  const status = root.querySelector('[data-form-status]');
  const errors = [...root.querySelectorAll<HTMLElement>('[data-form-error]')];
  if (!form || !main || !sticky || !status) throw new Error('Fixture markup is incomplete');
  return { root, form, main, sticky, status, errors };
}

function submit(form: HTMLFormElement) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

/** Lets the fetch promise and the code after it run. */
async function settle() {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('errorMessage', () => {
  const labels = { errorNetwork: 'Offline', errorServer: 'Broken' };

  it("shows the shop's words for a refusal and our own for other failures", () => {
    expect(errorMessage(new CartError('rejected', 'You can buy up to 3.', 422), labels)).toBe('You can buy up to 3.');
    expect(errorMessage(new CartError('network', 'Failed to fetch', null), labels)).toBe('Offline');
    expect(errorMessage(new CartError('server', 'The cart answered 500', 500), labels)).toBe('Broken');
  });
});

describe('product-form', () => {
  it('adds the variant and quantity, redraws the bag count and announces it', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(json(200, { items: [{ id: 101003, quantity: 2 }], sections: { [HEADER_ID]: header(4) } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { root, form, status } = page();
    submit(form);
    await settle();

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/cart/add.js');
    expect(typeof init?.body === 'string' ? JSON.parse(init.body) : null).toMatchObject({
      items: [{ id: 101003, quantity: 2 }],
      sections: HEADER_ID,
    });
    expect(root.querySelector('.header__bag')?.textContent).toBe('4');
    expect(status.textContent).toBe('Classic chef jacket is in your bag. Bag, 4 items');
  });

  it('shows a busy state on both buttons while the request runs', async () => {
    let answer: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(
        () =>
          new Promise<Response>((resolve) => {
            answer = resolve;
          }),
      ),
    );
    const { form, main, sticky } = page();
    submit(form);
    await settle();
    expect(main.getAttribute('aria-disabled')).toBe('true');
    expect(sticky.classList.contains('is-loading')).toBe(true);

    answer(json(200, { items: [] }));
    await settle();
    expect(main.getAttribute('aria-disabled')).toBe('false');
    expect(sticky.classList.contains('is-loading')).toBe(false);
  });

  it('sends one request for a double click', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(json(200, { items: [] })));
    vi.stubGlobal('fetch', fetchMock);
    const { form } = page();
    submit(form);
    submit(form);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows a refusal next to both buttons and announces it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() =>
        Promise.resolve(json(422, { status: 422, description: 'You can buy up to 3 with your staff account.' })),
      ),
    );
    const { form, errors, status } = page();
    submit(form);
    await settle();
    for (const slot of errors) {
      expect(slot.hidden).toBe(false);
      expect(slot.textContent).toBe('You can buy up to 3 with your staff account.');
    }
    expect(status.textContent).toBe('You can buy up to 3 with your staff account.');
  });

  it('explains a network failure and clears the message when the variant changes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const { root, form, errors } = page();
    submit(form);
    await settle();
    expect(errors[0]?.textContent).toBe("We couldn't reach the shop.");

    root.querySelector('section')?.dispatchEvent(new CustomEvent('variant:change', { detail: { variant: null } }));
    expect(errors.every((slot) => slot.hidden)).toBe(true);
  });
});
