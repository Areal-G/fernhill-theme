// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartError } from '../../../assets/cart-client.js';
import { lineErrorFor, lineErrors } from '../../../assets/cart-items.js';
import { mount } from './support/mount.ts';

const SECTION_ID = 'template--cart__main';
const HEADER_ID = 'sections--header-group__header';
const CAP_MESSAGE = 'You can buy up to 3 with your staff account. Lower this to 3.';

const labels = {
  errorNetwork: "We couldn't reach the shop.",
  errorServer: 'Something went wrong on our side.',
};

const header = (count: number) =>
  `<header id="shopify-section-${HEADER_ID}" class="shopify-section section-header"><a href="/cart" class="header__bag" aria-label="Bag, ${String(count)} items">${String(count)}</a></header>`;

const line = (index: number, key: string, title: string, quantity: number) => `
  <li data-line="${String(index)}" data-key="${key}" data-quantity="${String(quantity)}" data-reason="Change ${title} to check out.">
    <quantity-input>
      <button type="button" name="minus">−</button>
      <input type="number" name="updates[]" value="${String(quantity)}" min="0">
      <button type="button" name="plus">+</button>
    </quantity-input>
    <a href="/cart/change?line=${String(index)}&quantity=0" data-remove>Remove</a>
    <p id="LineError-${String(index)}" data-line-error hidden><span data-line-error-text></span></p>
  </li>`;

/** The bag section, as the theme renders it, with the cap at `cap` and one scarf. */
const section = (cap: number) => `
  <div id="shopify-section-${SECTION_ID}" class="shopify-section">
    <cart-items
      data-section-id="${SECTION_ID}"
      data-cart-add-url="/cart/add"
      data-cart-change-url="/cart/change"
      data-label-updated="Bag updated."
      data-banner-one="One thing to change before checkout."
      data-banner-many="A few things to change before checkout."
      data-reason-many="Change the marked items to check out."
      data-error-network="${labels.errorNetwork}"
      data-error-server="${labels.errorServer}"
    >
      <form action="/cart" method="post">
        <div data-cart-banner hidden><strong data-cart-banner-title></strong></div>
        <ul>${line(1, '500101:a', 'Line cook cap', cap)}${line(2, '500201:b', 'Wool scarf', 1)}</ul>
        <p data-subtotal>${String(cap * 18 + 30)}</p>
        <button type="submit" name="checkout" data-checkout>Check out</button>
        <p id="CheckoutReason" data-checkout-reason hidden></p>
      </form>
      <p role="status" data-cart-status></p>
    </cart-items>
  </div>`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const capRefused = () => json(422, { status: 422, message: 'Cart Error', description: CAP_MESSAGE });

const accepted = (cap: number) =>
  json(200, {
    item_count: cap + 1,
    sections: { [SECTION_ID]: section(cap), [HEADER_ID]: header(cap + 1) },
  });

function page() {
  const root = mount(`${header(5)}${section(4)}`);
  function query(selector: string): HTMLElement;
  function query<T extends Element>(selector: string, type: new () => T): T;
  function query(selector: string, type: new () => Element = HTMLElement) {
    const element = root.querySelector(selector);
    if (!(element instanceof type)) throw new Error(`No ${selector}`);
    return element;
  }
  return {
    root,
    query,
    capInput: () => query('[data-key="500101:a"] input', HTMLInputElement),
    capError: () => query('[data-key="500101:a"] [data-line-error]'),
    banner: () => query('[data-cart-banner]'),
    checkout: () => query('[data-checkout]', HTMLButtonElement),
    reason: () => query('[data-checkout-reason]'),
    status: () => query('[data-cart-status]'),
    click: (selector: string) => {
      query(selector).click();
    },
  };
}

function stubFetch(...responses: (() => Response | Promise<Response>)[]) {
  const fetchMock = vi.fn<typeof fetch>(() => {
    const next = responses.shift();
    if (!next) throw new Error('Unexpected request');
    return Promise.resolve(next());
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sent(fetchMock: ReturnType<typeof stubFetch>, call: number): unknown {
  const body = fetchMock.mock.calls[call]?.[1]?.body;
  if (typeof body !== 'string') throw new Error('No JSON body');
  return JSON.parse(body);
}

/** A response the test hands over when it chooses. */
function deferred() {
  const handle: { resolve?: (response: Response) => void } = {};
  const promise = new Promise<Response>((resolve) => {
    handle.resolve = resolve;
  });
  return { promise, resolve: (response: Response) => handle.resolve?.(response) };
}

async function settle() {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  lineErrors.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('lineErrorFor', () => {
  it("shows the shop's own words for a refusal, which blocks checkout", () => {
    expect(lineErrorFor(new CartError('rejected', CAP_MESSAGE, 422), labels)).toEqual({
      message: CAP_MESSAGE,
      blocksCheckout: true,
    });
  });

  it('explains connection and server trouble without blocking checkout', () => {
    expect(lineErrorFor(new CartError('network', 'Failed to fetch', 0), labels)).toEqual({
      message: labels.errorNetwork,
      blocksCheckout: false,
    });
    expect(lineErrorFor(new CartError('server', 'Bad gateway', 502), labels)).toEqual({
      message: labels.errorServer,
      blocksCheckout: false,
    });
  });
});

describe('cart-items', () => {
  it('saves a new quantity by line and redraws the bag and the header count', async () => {
    const fetchMock = stubFetch(() => accepted(3));
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="minus"]');
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/cart/change.js');
    expect(sent(fetchMock, 0)).toMatchObject({ line: 1, quantity: 3, sections: `${SECTION_ID},${HEADER_ID}` });
    expect(bag.capInput().value).toBe('3');
    expect(bag.query('[data-subtotal]').textContent).toBe('84');
    expect(bag.query('.header__bag').getAttribute('aria-label')).toBe('Bag, 4 items');
    expect(bag.status().textContent).toBe('Bag updated. Bag, 4 items');
  });

  it('keeps the old quantity, shows the reason and blocks checkout when the shop refuses', async () => {
    stubFetch(capRefused);
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="plus"]');
    await settle();

    expect(bag.capInput().value).toBe('4');
    expect(bag.capError().hidden).toBe(false);
    expect(bag.capError().textContent).toContain(CAP_MESSAGE);
    expect(bag.capInput().getAttribute('aria-invalid')).toBe('');
    expect(bag.capInput().getAttribute('aria-describedby')).toBe('LineError-1');
    expect(bag.banner().hidden).toBe(false);
    expect(bag.banner().textContent).toContain('One thing to change before checkout.');
    expect(bag.checkout().getAttribute('aria-disabled')).toBe('true');
    expect(bag.checkout().getAttribute('aria-describedby')).toBe('CheckoutReason');
    expect(bag.reason().textContent).toBe('Change Line cook cap to check out.');
    expect(bag.status().textContent).toBe(CAP_MESSAGE);
  });

  it('stops checkout while a line has a refusal, and lets it through once fixed', async () => {
    stubFetch(capRefused, () => accepted(3));
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="plus"]');
    await settle();

    const blocked = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: bag.checkout() });
    bag.query('form').dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);

    bag.click('[data-key="500101:a"] button[name="minus"]');
    await settle();
    expect(bag.capError().hidden).toBe(true);
    expect(bag.banner().hidden).toBe(true);
    expect(bag.checkout().getAttribute('aria-disabled')).toBe('false');
    expect(bag.reason().hidden).toBe(true);

    const allowed = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: bag.checkout() });
    bag.query('form').dispatchEvent(allowed);
    expect(allowed.defaultPrevented).toBe(false);
  });

  it("keeps one line's error when another line changes", async () => {
    stubFetch(capRefused, () => accepted(4));
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="plus"]');
    await settle();
    bag.click('[data-key="500201:b"] button[name="plus"]');
    await settle();

    expect(bag.capError().hidden).toBe(false);
    expect(bag.checkout().getAttribute('aria-disabled')).toBe('true');
  });

  it("says so when the shop can't be reached, without blocking checkout", async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="minus"]');
    await settle();

    expect(bag.capInput().value).toBe('4');
    expect(bag.capError().textContent).toContain(labels.errorNetwork);
    expect(bag.capInput().hasAttribute('aria-invalid')).toBe(false);
    expect(bag.banner().hidden).toBe(true);
    expect(bag.checkout().getAttribute('aria-disabled')).toBe('false');
  });

  it('removes a line with quantity 0 instead of following the link', async () => {
    const fetchMock = stubFetch(() => accepted(4));
    const bag = page();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    bag.query('[data-key="500201:b"] [data-remove]').dispatchEvent(click);
    await settle();

    expect(click.defaultPrevented).toBe(true);
    expect(sent(fetchMock, 0)).toMatchObject({ line: 2, quantity: 0 });
  });

  it('sends quick changes one after another, so the last one wins', async () => {
    const first = deferred();
    const fetchMock = stubFetch(
      () => first.promise,
      () => accepted(2),
    );
    const bag = page();
    bag.click('[data-key="500101:a"] button[name="minus"]');
    bag.click('[data-key="500101:a"] button[name="minus"]');
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    first.resolve(accepted(3));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sent(fetchMock, 1)).toMatchObject({ line: 1, quantity: 2 });
    expect(bag.capInput().value).toBe('2');
  });

  it('keeps the update and quantity fields in the form, so the bag works without JavaScript', () => {
    const bag = page();
    expect(bag.query('form').getAttribute('action')).toBe('/cart');
    expect(bag.root.querySelectorAll('form input[name="updates[]"]')).toHaveLength(2);
  });
});
