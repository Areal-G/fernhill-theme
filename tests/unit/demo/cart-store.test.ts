import { describe, expect, it } from 'vitest';
import {
  CartFailure,
  createCartStore,
  itemCount,
  lineKey,
  readStoredLines,
  STORAGE_KEY,
} from '../../../tools/demo/browser/cart-store.js';
import { buildCart } from '../../../tools/preview/drops/cart.ts';
import { CAP_MESSAGE } from '../../e2e/helpers/cart.ts';
import {
  CAP,
  catalog,
  fixtures,
  JACKET,
  memoryStorage,
  SCARF,
  seed,
  SOLD_OUT,
  staffLimit,
  store,
} from './support/catalog.ts';

function bag(options: { lines?: { variant_id: number; quantity: number }[]; staff?: boolean } = {}) {
  const storage = memoryStorage(
    options.lines ? { [STORAGE_KEY]: JSON.stringify({ version: 1, lines: options.lines }) } : {},
  );
  const cart = createCartStore({
    catalog,
    storage,
    seed,
    currency: 'USD',
    limit: options.staff ? staffLimit : null,
  });
  return { cart, storage };
}

function failure(run: () => unknown): CartFailure {
  try {
    run();
  } catch (error) {
    if (error instanceof CartFailure) return error;
    throw error;
  }
  throw new Error('Expected the cart to refuse');
}

const quantities = (cart: ReturnType<typeof bag>['cart']) => cart.lines.map((line) => [line.variant_id, line.quantity]);

describe('the demo bag', () => {
  it('starts a first visit with the seed bag, the one the preview bag page shows', () => {
    const { cart } = bag();
    expect(quantities(cart)).toEqual([
      [CAP, 3],
      [SCARF, 1],
    ]);
    expect(cart.itemCount).toBe(4);
  });

  it('keeps an emptied bag empty instead of seeding it again', () => {
    expect(bag({ lines: [] }).cart.itemCount).toBe(0);
  });

  it('adds a new variant as the first line, as Shopify lists the newest line first', () => {
    const { cart } = bag();
    const [added] = cart.add([{ id: JACKET, quantity: 2 }]);
    expect(added).toMatchObject({ variant_id: JACKET, quantity: 2, key: lineKey(JACKET) });
    expect(quantities(cart)[0]).toEqual([JACKET, 2]);
    expect(cart.itemCount).toBe(6);
  });

  it('raises the quantity when the variant is already in the bag', () => {
    const { cart } = bag({ lines: [{ variant_id: SCARF, quantity: 1 }] });
    cart.add([{ id: SCARF, quantity: 2 }]);
    expect(quantities(cart)).toEqual([[SCARF, 3]]);
  });

  it('adds one when no quantity is given, and reads form strings', () => {
    const { cart } = bag({ lines: [] });
    cart.add([{ id: String(JACKET) }]);
    cart.add([{ id: String(JACKET), quantity: '2' }]);
    expect(quantities(cart)).toEqual([[JACKET, 3]]);
  });

  it('changes a line by position, key or variant id', () => {
    const { cart } = bag();
    cart.change({ line: 2, quantity: 2 });
    cart.change({ id: lineKey(CAP), quantity: 1 });
    cart.change({ id: SCARF, quantity: 3 });
    expect(quantities(cart)).toEqual([
      [CAP, 1],
      [SCARF, 3],
    ]);
  });

  it('removes a line set to quantity 0', () => {
    const { cart } = bag();
    const result = cart.change({ line: 1, quantity: 0 });
    expect(quantities(cart)).toEqual([[SCARF, 1]]);
    expect(result.item_count).toBe(1);
  });

  it('updates several lines at once by key or variant id, adding new variants', () => {
    const { cart } = bag();
    cart.update({ [lineKey(CAP)]: 0, [String(SCARF)]: 2, [String(JACKET)]: 1 });
    expect(quantities(cart)).toEqual([
      [SCARF, 2],
      [JACKET, 1],
    ]);
  });

  it('updates by position with a list of quantities', () => {
    const { cart } = bag();
    cart.update([2, 0]);
    expect(quantities(cart)).toEqual([[CAP, 2]]);
  });

  it('clears the bag', () => {
    const { cart } = bag();
    expect(cart.clear()).toMatchObject({ item_count: 0, items: [], total_price: 0 });
  });

  it('saves every change and reads it back on the next page', () => {
    const { cart, storage } = bag();
    cart.add([{ id: JACKET, quantity: 1 }]);
    cart.change({ id: CAP, quantity: 2 });
    const next = createCartStore({ catalog, storage, seed: [], currency: 'USD', limit: null });
    expect(quantities(next)).toEqual(quantities(cart));
    expect(readStoredLines(storage)).toEqual(cart.lines);
  });

  it('ignores stored lines it cannot read and variants that no longer exist', () => {
    expect(readStoredLines(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toBeNull();
    expect(readStoredLines(memoryStorage({ [STORAGE_KEY]: '{"version":99,"lines":[]}' }))).toBeNull();
    const { cart } = bag({
      lines: [
        { variant_id: 1, quantity: 1 },
        { variant_id: SCARF, quantity: 2 },
      ],
    });
    expect(quantities(cart)).toEqual([[SCARF, 2]]);
  });

  it('still works when storage refuses to save', () => {
    const cart = createCartStore({
      catalog,
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
      seed: [],
      currency: 'USD',
      limit: null,
    });
    cart.add([{ id: SCARF, quantity: 1 }]);
    expect(cart.itemCount).toBe(1);
  });

  it('counts items across lines', () => {
    expect(itemCount(seed)).toBe(4);
  });
});

describe('refusals, with the status and body Shopify sends', () => {
  it('refuses an unknown variant with a 404', () => {
    const error = failure(() => bag().cart.add([{ id: 1, quantity: 1 }]));
    expect(error.status).toBe(404);
    expect(error.body).toEqual({ status: 404, message: 'Cart Error', description: 'Cannot find variant' });
  });

  it('refuses a sold-out variant with a 422', () => {
    const error = failure(() => bag().cart.add([{ id: SOLD_OUT, quantity: 1 }]));
    expect(error.status).toBe(422);
    expect(error.body.description).toBe("The product 'Classic chef jacket - White / 3XL' is already sold out.");
  });

  it('refuses a line that does not exist with a 400', () => {
    const error = failure(() => bag().cart.change({ line: 9, quantity: 1 }));
    expect(error.status).toBe(400);
    expect(error.body.message).toBe('no valid id or line parameter');
    expect(failure(() => bag().cart.change({ line: 1, quantity: -1 })).status).toBe(400);
  });

  it('applies the Staff Store limit to staff: the same 422 the preview tests use', () => {
    const { cart } = bag({ staff: true });
    const change = failure(() => cart.change({ line: 1, quantity: 4 }));
    expect(change.status).toBe(422);
    expect(change.body).toEqual({ status: 422, message: 'Cart Error', description: CAP_MESSAGE });
    const add = failure(() => cart.add([{ id: CAP, quantity: 1 }]));
    expect(add.body.description).toBe('You can buy up to 3 with your staff account.');
    expect(quantities(cart)[0]).toEqual([CAP, 3]);
  });

  it('leaves the bag as it was when part of a request is refused', () => {
    const { cart } = bag({ staff: true });
    failure(() =>
      cart.add([
        { id: JACKET, quantity: 1 },
        { id: CAP, quantity: 1 },
      ]),
    );
    failure(() => cart.update({ [String(SCARF)]: 2, [String(CAP)]: 5 }));
    expect(quantities(cart)).toEqual([
      [CAP, 3],
      [SCARF, 1],
    ]);
  });

  it('has no limit for shoppers', () => {
    const { cart } = bag();
    cart.change({ line: 1, quantity: 5 });
    expect(quantities(cart)[0]).toEqual([CAP, 5]);
  });
});

describe('cart JSON', () => {
  it('matches the preview cart for the same bag: totals, count and each line', () => {
    for (const name of ['default', 'staff-bag', 'staff-bag-within-limit', 'one-cap', 'empty']) {
      const fixture = fixtures.carts.get(name);
      if (!fixture) throw new Error(`No cart ${name}`);
      const preview = buildCart(fixture, store.products, 'USD');
      const lines = preview.items.map((item) => ({ variant_id: item.variant_id, quantity: item.quantity }));
      const json = bag({ lines }).cart.cart();
      expect(json, name).toMatchObject({
        item_count: preview.item_count,
        total_price: preview.total_price,
        original_total_price: preview.original_total_price,
        items_subtotal_price: preview.items_subtotal_price,
        total_discount: preview.total_discount,
        requires_shipping: preview.requires_shipping,
        currency: preview.currency.iso_code,
      });
      expect(json.items, name).toEqual(
        preview.items.map(
          (item) =>
            expect.objectContaining({
              id: item.id,
              variant_id: item.variant_id,
              product_id: item.product_id,
              quantity: item.quantity,
              title: item.title,
              price: item.price,
              line_price: item.line_price,
              final_price: item.final_price,
              final_line_price: item.final_line_price,
              original_line_price: item.original_line_price,
              sku: item.sku,
              vendor: item.vendor,
              url: item.url,
              options_with_values: item.options_with_values,
              image: item.image?.src ?? null,
            }) as unknown,
        ),
      );
    }
  });

  it('has the fields of Shopify’s cart and line item objects', () => {
    const json = bag().cart.cart();
    expect(Object.keys(json).sort()).toEqual(
      [
        'attributes',
        'cart_level_discount_applications',
        'currency',
        'item_count',
        'items',
        'items_subtotal_price',
        'note',
        'original_total_price',
        'requires_shipping',
        'token',
        'total_discount',
        'total_price',
        'total_weight',
      ].sort(),
    );
    expect(json.items[0]).toMatchObject({
      key: lineKey(CAP),
      handle: 'line-cook-cap',
      product_title: 'Line cook cap',
      variant_title: 'Washed grey / One size',
      variant_options: ['Washed grey', 'One size'],
      product_has_only_default_variant: false,
      featured_image: {
        url: '/images/cap.jpg',
        width: expect.any(Number) as unknown,
        height: expect.any(Number) as unknown,
      },
      properties: {},
      discounts: [],
    });
  });

  it('keys each line like Shopify: the variant id and 32 hex digits, the same on every visit', () => {
    expect(lineKey(CAP)).toMatch(new RegExp(`^${String(CAP)}:[0-9a-f]{32}$`));
    expect(lineKey(CAP)).toBe(lineKey(CAP));
    expect(lineKey(CAP)).not.toBe(lineKey(SCARF));
  });
});
