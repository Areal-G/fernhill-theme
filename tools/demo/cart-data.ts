// What the demo's browser bag needs from the theme and the fixtures: every variant it can sell, each variant's
// bag line and the bag section around the lines (rendered with the real Liquid), the free-shipping threshold,
// the staff allowance and limit, and the header's bag labels. Written to /_demo/cart.json by the demo build.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { buildStore } from '../preview/drops/store.ts';
import { findVariant, type Product, type Variant } from '../preview/drops/product.ts';
import { translate } from '../preview/filters/translate.ts';
import type { Fixtures } from '../preview/fixtures/load.ts';
import type { CartFixture } from '../preview/fixtures/schema.ts';
import { renderRoutePage, type Theme } from '../preview/render-page.ts';
import { parseThemeJson, readSchema } from '../preview/schema.ts';
import { STAFF_CUSTOMER, type View } from './routes.ts';

/** The bag a first visit starts with: the one the preview's bag page shows. */
export const SEED_CART = 'staff-bag-within-limit';

/**
 * The Staff Store app's refusals. In a real shop the app's cart validation sends them; the preview's tests use
 * the same wording (tests/e2e/helpers/cart.ts).
 */
export const STAFF_LIMIT_MESSAGES = {
  add: 'You can buy up to {{ limit }} with your staff account.',
  change: 'You can buy up to {{ limit }} with your staff account. Lower this to {{ limit }}.',
};

const EVERY_VARIANT_CART = 'demo-every-variant';
const CART_LINE = /<li\s+class="cart-line"[\s\S]*?<\/li>/g;
const LINE_VARIANT = /data-key="(\d+):/;

export interface CatalogVariant {
  id: number;
  product_id: number;
  handle: string;
  title: string;
  product_title: string;
  product_type: string;
  vendor: string;
  variant_title: string | null;
  variant_options: string[];
  options_with_values: { name: string; value: string }[];
  product_has_only_default_variant: boolean;
  price: number;
  available: boolean;
  sku: string;
  url: string;
  image: { url: string; width: number; height: number; alt: string } | null;
}

export interface CartData {
  currency: string;
  limit: { perItem: number; add: string; change: string };
  catalog: Record<string, CatalogVariant>;
  view: {
    sectionId: string;
    moneyFormat: string;
    freeShippingOverCents: number | null;
    shipping: { free: string; atCheckout: string };
    allowanceCents: number | null;
    lines: Record<string, string>;
    shells: Record<View, { filled: string; empty: string }>;
  };
}

export interface BagLabels {
  zero?: string;
  one: string;
  other: string;
}

const cartTemplate = z.object({
  sections: z.record(
    z.string(),
    z.object({ type: z.string(), settings: z.record(z.string(), z.unknown()).optional() }),
  ),
});

export function catalogVariant(product: Product, variant: Variant): CatalogVariant {
  const single = product.has_only_default_variant;
  const image = variant.featured_image;
  return {
    id: variant.id,
    product_id: product.id,
    handle: product.handle,
    title: single ? product.title : `${product.title} - ${variant.title}`,
    product_title: product.title,
    product_type: product.type,
    vendor: product.vendor,
    variant_title: single ? null : variant.title,
    variant_options: variant.options,
    options_with_values: single
      ? []
      : product.options.map((name, position) => ({ name, value: variant.options[position] ?? '' })),
    product_has_only_default_variant: single,
    price: variant.price,
    available: variant.available,
    sku: variant.sku,
    url: variant.url,
    image: image ? { url: image.src, width: image.width, height: image.height, alt: image.alt } : null,
  };
}

/** The bag section's id and its settings, from templates/cart.json and the section's schema. */
function cartSection(theme: Theme): { id: string; freeShippingOver: unknown } {
  const file = 'templates/cart.json';
  const template = cartTemplate.parse(parseThemeJson(readFileSync(path.join(theme.root, file), 'utf8'), file));
  const entry = Object.entries(template.sections).find(([, section]) => section.type === 'main-cart');
  if (!entry) throw new Error(`${file} has no main-cart section`);
  const [key, section] = entry;
  const schemaFile = 'sections/main-cart.liquid';
  const schema = readSchema(readFileSync(path.join(theme.root, schemaFile), 'utf8'), schemaFile);
  const fallback = schema.settings.find((setting) => setting.id === 'free_shipping_over')?.default;
  return { id: `template--cart__${key}`, freeShippingOver: section.settings?.free_shipping_over ?? fallback };
}

export function bagLabels(theme: Theme): BagLabels {
  const labels = z
    .object({
      sections: z.object({
        header: z.object({ bag: z.object({ zero: z.string().optional(), one: z.string(), other: z.string() }) }),
      }),
    })
    .parse(theme.translations).sections.header.bag;
  return labels.zero === undefined
    ? { one: labels.one, other: labels.other }
    : { zero: labels.zero, one: labels.one, other: labels.other };
}

export function seedLines(fixtures: Fixtures, name = SEED_CART): { variant_id: number; quantity: number }[] {
  const store = buildStore(fixtures, { path: '/', query: new URLSearchParams() });
  const cart = fixtures.carts.get(name);
  if (!cart) throw new Error(`No cart fixture "${name}"`);
  return cart.items.map((item) => {
    const product = store.products.get(item.product);
    if (!product) throw new Error(`No product "${item.product}"`);
    return { variant_id: findVariant(product, item.options).id, quantity: item.quantity };
  });
}

export async function buildCartData(fixtures: Fixtures, theme: Theme): Promise<CartData> {
  const store = buildStore(fixtures, { path: '/cart', query: new URLSearchParams() });
  const products = [...store.products.values()];
  const catalog: Record<string, CatalogVariant> = {};
  for (const product of products) {
    for (const variant of product.variants) catalog[String(variant.id)] = catalogVariant(product, variant);
  }

  const everyVariant: CartFixture = {
    items: products.flatMap((product) =>
      product.variants.map((variant) => ({ product: product.handle, options: variant.options, quantity: 1 })),
    ),
    note: '',
  };
  const withEveryVariant: Fixtures = {
    ...fixtures,
    carts: new Map([...fixtures.carts, [EVERY_VARIANT_CART, everyVariant]]),
  };
  const section = cartSection(theme);
  const renderBag = async (view: View, cart: string) => {
    const customer = view === 'staff' ? STAFF_CUSTOMER : null;
    const route = { name: `demo-bag-${view}`, template: 'cart', path: '/cart', customer, cart };
    const html = (await renderRoutePage(route, withEveryVariant, theme)).sections.get(section.id);
    if (html === undefined) throw new Error(`The bag page has no section ${section.id}`);
    return html;
  };

  const filled = {
    shopper: await renderBag('shopper', EVERY_VARIANT_CART),
    staff: await renderBag('staff', EVERY_VARIANT_CART),
  };
  // The lines are the same for both views, so they are kept once and the shells keep an empty list.
  const shells: Record<View, { filled: string; empty: string }> = {
    shopper: { filled: filled.shopper.replace(CART_LINE, ''), empty: await renderBag('shopper', 'empty') },
    staff: { filled: filled.staff.replace(CART_LINE, ''), empty: await renderBag('staff', 'empty') },
  };
  const lines: Record<string, string> = {};
  for (const [line] of filled.staff.matchAll(CART_LINE)) {
    const variantId = LINE_VARIANT.exec(line)?.[1];
    if (!variantId) throw new Error('A bag line has no data-key');
    lines[variantId] = line;
  }
  if (Object.keys(lines).length !== Object.keys(catalog).length) {
    throw new Error(
      `Rendered ${String(Object.keys(lines).length)} bag lines for ${String(Object.keys(catalog).length)} variants`,
    );
  }

  const staff = fixtures.customers.get(STAFF_CUSTOMER)?.app_allowance;
  if (!staff) throw new Error(`fixtures/customers/${STAFF_CUSTOMER}.json has no app_allowance`);
  const freeOver = section.freeShippingOver;
  const none = new Map<string, unknown>();
  return {
    currency: store.shop.currency,
    limit: { perItem: staff.per_item_limit, ...STAFF_LIMIT_MESSAGES },
    catalog,
    view: {
      sectionId: section.id,
      moneyFormat: store.shop.money_format,
      freeShippingOverCents: typeof freeOver === 'number' ? Math.round(freeOver * 100) : null,
      shipping: {
        free: translate(theme.translations, 'sections.main_cart.shipping_free', none),
        atCheckout: translate(theme.translations, 'sections.main_cart.shipping_at_checkout', none),
      },
      allowanceCents: staff.remaining_cents,
      lines,
      shells,
    },
  };
}
