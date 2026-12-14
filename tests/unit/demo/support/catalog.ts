import {
  catalogVariant,
  seedLines,
  STAFF_LIMIT_MESSAGES,
  type CatalogVariant,
} from '../../../../tools/demo/cart-data.ts';
import { buildStore } from '../../../../tools/preview/drops/store.ts';
import { findVariant } from '../../../../tools/preview/drops/product.ts';
import { loadFixtures } from '../../../../tools/preview/fixtures/load.ts';

export const fixtures = loadFixtures();
export const store = buildStore(fixtures, { path: '/cart', query: new URLSearchParams() });

export const catalog: Record<string, CatalogVariant> = {};
for (const product of store.products.values()) {
  for (const variant of product.variants) catalog[String(variant.id)] = catalogVariant(product, variant);
}

export const staffLimit = { perItem: 3, ...STAFF_LIMIT_MESSAGES };
export const seed = seedLines(fixtures);

/** A variant's id by product handle and option values. */
export function variantId(handle: string, options: string[]): number {
  const product = store.products.get(handle);
  if (!product) throw new Error(`No product ${handle}`);
  return findVariant(product, options).id;
}

export const CAP = variantId('line-cook-cap', ['Washed grey', 'One size']);
export const SCARF = variantId('wool-scarf', ['Oatmeal', 'One size']);
export const JACKET = variantId('classic-chef-jacket', ['White', 'M']);
export const SOLD_OUT = variantId('classic-chef-jacket', ['White', '3XL']);

/** An in-memory stand-in for localStorage. */
export function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}
