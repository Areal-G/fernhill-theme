// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { CartError, createCartClient } from '../../../assets/cart-client.js';

const routes = { cartAddUrl: '/cart/add', cartChangeUrl: '/cart/change' };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function client(respond: () => Promise<Response>) {
  const fetchImpl = vi.fn<typeof fetch>(respond);
  return { cart: createCartClient(routes, fetchImpl), fetchImpl };
}

function sentBody(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== 'string') throw new Error('Expected a JSON body');
  return JSON.parse(init.body);
}

async function failure(promise: Promise<unknown>): Promise<CartError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CartError) return error;
    throw error;
  }
  throw new Error('Expected the request to fail');
}

describe('cart client', () => {
  it('adds an item and returns the sections it asked for', async () => {
    const { cart, fetchImpl } = client(() =>
      Promise.resolve(json(200, { items: [{ id: 101003 }], sections: { header: '<a>3</a>', broken: null } })),
    );
    const result = await cart.add({ id: 101003, quantity: 1 }, ['header']);

    expect(result).toEqual({ itemCount: null, sections: { header: '<a>3</a>' } });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('/cart/add.js');
    expect(init?.method).toBe('POST');
    expect(sentBody(init)).toEqual({
      items: [{ id: 101003, quantity: 1 }],
      sections: 'header',
      sections_url: '/',
    });
  });

  it('changes a line and reads the new item count', async () => {
    const { cart, fetchImpl } = client(() => Promise.resolve(json(200, { item_count: 4, sections: {} })));
    const result = await cart.change({ line: 1, quantity: 3 });

    expect(result.itemCount).toBe(4);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('/cart/change.js');
    expect(sentBody(init)).toEqual({ line: 1, quantity: 3 });
  });

  it("turns a 422 into a rejection with the shop's description", async () => {
    const { cart } = client(() =>
      Promise.resolve(
        json(422, {
          status: 422,
          message: 'Cart Error',
          description: 'You can buy up to 3 with your staff account. Lower this to 3.',
        }),
      ),
    );
    const error = await failure(cart.change({ line: 1, quantity: 5 }));

    expect(error.kind).toBe('rejected');
    expect(error.status).toBe(422);
    expect(error.message).toBe('You can buy up to 3 with your staff account. Lower this to 3.');
  });

  it('treats a 422 without a description as a server failure', async () => {
    const { cart } = client(() => Promise.resolve(json(422, { status: 422, message: 'Cart Error' })));
    const error = await failure(cart.add({ id: 1, quantity: 1 }));
    expect(error.kind).toBe('server');
  });

  it('reports other failures and unreadable answers as server failures', async () => {
    const statuses = client(() => Promise.resolve(json(500, { message: 'Oops' })));
    expect(await failure(statuses.cart.add({ id: 1, quantity: 1 }))).toMatchObject({ kind: 'server', status: 500 });

    const html = client(() => Promise.resolve(new Response('<html>', { status: 200 })));
    expect(await failure(html.cart.add({ id: 1, quantity: 1 }))).toMatchObject({ kind: 'server', status: 200 });
  });

  it('reports a request that never reached the shop as a network failure', async () => {
    const { cart } = client(() => Promise.reject(new TypeError('Failed to fetch')));
    const error = await failure(cart.add({ id: 1, quantity: 1 }));

    expect(error.kind).toBe('network');
    expect(error.status).toBeNull();
    expect(error.message).toBe('Failed to fetch');
  });

  it('shares one request between identical calls in flight', async () => {
    const answers: ((response: Response) => void)[] = [];
    const { cart, fetchImpl } = client(
      () =>
        new Promise<Response>((resolve) => {
          answers.push(resolve);
        }),
    );
    const first = cart.add({ id: 1, quantity: 1 });
    const second = cart.add({ id: 1, quantity: 1 });
    const different = cart.add({ id: 1, quantity: 2 });

    expect(second).toBe(first);
    expect(different).not.toBe(first);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const answer of answers) answer(json(200, { items: [] }));
    await Promise.all([first, different]);
  });

  it('sends a repeat request once the first has finished', async () => {
    const { cart, fetchImpl } = client(() => Promise.resolve(json(200, { items: [] })));
    await cart.add({ id: 1, quantity: 1 });
    await cart.add({ id: 1, quantity: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('lets a failed request be tried again', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(json(200, { items: [] }));
    const cart = createCartClient(routes, fetchImpl);
    await expect(cart.add({ id: 1, quantity: 1 })).rejects.toBeInstanceOf(CartError);
    await expect(cart.add({ id: 1, quantity: 1 })).resolves.toEqual({ itemCount: null, sections: {} });
  });
});
