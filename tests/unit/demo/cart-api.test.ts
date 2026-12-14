import { describe, expect, it, vi } from 'vitest';
import { createCartApi, formFields, isCartEndpoint, readBody } from '../../../tools/demo/browser/cart-api.js';
import { createCartStore, lineKey } from '../../../tools/demo/browser/cart-store.js';
import { CAP_MESSAGE } from '../../e2e/helpers/cart.ts';
import { CAP, catalog, JACKET, memoryStorage, SCARF, seed, staffLimit } from './support/catalog.ts';

function api(options: { staff?: boolean; lines?: { variant_id: number; quantity: number }[] } = {}) {
  const store = createCartStore({
    catalog,
    storage: memoryStorage(),
    seed: options.lines ?? seed,
    currency: 'USD',
    limit: options.staff ? staffLimit : null,
  });
  const renderSections = vi.fn((ids: string[]) =>
    Promise.resolve(Object.fromEntries(ids.map((id) => [id, id === 'missing' ? null : `<div id="${id}"></div>`]))),
  );
  const answer = createCartApi(store, renderSections);
  const send = async (path: string, body?: unknown, method = 'POST') => {
    const request = new Request(`http://demo.local${path}`, {
      method,
      ...(body === undefined
        ? {}
        : body instanceof URLSearchParams || body instanceof FormData
          ? { body }
          : {
              // A string is sent as it is, so a test can send broken JSON.
              body: typeof body === 'string' ? body : JSON.stringify(body),
              headers: { 'Content-Type': 'application/json' },
            }),
    });
    const response = await answer({ method, url: new URL(request.url), body: () => readBody(request) });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };
  return { store, send, renderSections };
}

describe('the demo Ajax Cart API', () => {
  it('answers only the cart endpoints', () => {
    for (const path of [
      '/cart.js',
      '/cart.json',
      '/cart/add.js',
      '/cart/change.js',
      '/cart/update.js',
      '/cart/clear.js',
    ]) {
      expect(isCartEndpoint(path), path).toBe(true);
    }
    for (const path of ['/cart', '/cart/add', '/products/x.js', '/cart/checkout'])
      expect(isCartEndpoint(path), path).toBe(false);
  });

  it('GET /cart.js sends the cart', async () => {
    const { send } = api();
    const { status, json } = await send('/cart.js', undefined, 'GET');
    expect(status).toBe(200);
    expect(json).toMatchObject({ item_count: 4, total_price: 8400 });
  });

  it('POST /cart/add.js with items[] sends the added lines', async () => {
    const { send } = api();
    const { status, json } = await send('/cart/add.js', { items: [{ id: JACKET, quantity: 1 }] });
    expect(status).toBe(200);
    expect(json.items).toEqual([expect.objectContaining({ variant_id: JACKET, quantity: 1, key: lineKey(JACKET) })]);
  });

  it('POST /cart/add.js with one id sends that line, from a form body too', async () => {
    const { send, store } = api();
    const form = new URLSearchParams({ id: String(JACKET), quantity: '2' });
    const { json } = await send('/cart/add.js', form);
    expect(json).toMatchObject({ variant_id: JACKET, quantity: 2 });
    expect(store.itemCount).toBe(6);
  });

  it('asks for the sections a request names and sends them back, null for one it cannot draw', async () => {
    const { send, renderSections } = api();
    const { json } = await send('/cart/change.js', { line: 2, quantity: 0, sections: 'header,missing' });
    expect(renderSections).toHaveBeenCalledWith(['header', 'missing']);
    expect(json.sections).toEqual({ header: '<div id="header"></div>', missing: null });
    expect(json.item_count).toBe(3);
  });

  it('takes sections as a list as well', async () => {
    const { send, renderSections } = api();
    await send('/cart/add.js', { id: SCARF, sections: ['bag', 'header'] });
    expect(renderSections).toHaveBeenCalledWith(['bag', 'header']);
  });

  it('POST /cart/update.js and /cart/clear.js send the cart', async () => {
    const { send } = api();
    const form = new URLSearchParams();
    form.append(`updates[${lineKey(CAP)}]`, '1');
    expect((await send('/cart/update.js', form)).json).toMatchObject({ item_count: 2 });
    expect((await send('/cart/update.js', { updates: [0, 5] })).json).toMatchObject({ item_count: 5 });
    expect((await send('/cart/clear.js')).json).toMatchObject({ item_count: 0, items: [] });
  });

  it('answers as the preview’s bag tests expect: a refused fifth cap, then 3 accepted', async () => {
    // tests/e2e/helpers/cart.ts (mockStaffLimit) answers /cart/change.js on the cart-over-limit page this way.
    const { send } = api({
      staff: true,
      lines: [
        { variant_id: CAP, quantity: 4 },
        { variant_id: SCARF, quantity: 1 },
      ],
    });
    expect(await send('/cart/change.js', { line: 1, quantity: 5 })).toEqual({
      status: 422,
      json: { status: 422, message: 'Cart Error', description: CAP_MESSAGE },
    });
    const accepted = await send('/cart/change.js', { line: 1, quantity: 3, sections: 'bag' });
    expect(accepted.status).toBe(200);
    expect(accepted.json).toMatchObject({ item_count: 4, sections: { bag: expect.any(String) as unknown } });
  });

  it('sends Shopify’s errors for bad requests', async () => {
    const { send } = api();
    expect((await send('/cart/add.js', { id: 1 })).status).toBe(404);
    expect((await send('/cart/change.js', { line: 7, quantity: 1 })).status).toBe(400);
    expect((await send('/cart/add.js', '{"id":', 'POST')).status).toBe(400);
    expect((await send('/cart/add.js', undefined, 'GET')).status).toBe(405);
  });
});

describe('formFields', () => {
  it('reads Shopify’s bracketed field names', () => {
    const form = new URLSearchParams();
    form.append('items[0][id]', '1');
    form.append('items[0][quantity]', '2');
    form.append('items[1][id]', '3');
    form.append('updates[]', '4');
    form.append('updates[]', '5');
    form.append('note', 'hi');
    expect(formFields(form)).toEqual({
      items: [{ id: '1', quantity: '2' }, { id: '3' }],
      updates: ['4', '5'],
      note: 'hi',
    });
    const keyed = new URLSearchParams([['updates[123:abc]', '2']]);
    expect(formFields(keyed)).toEqual({ updates: { '123:abc': '2' } });
  });
});
