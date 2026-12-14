// Loads and validates everything in fixtures/. Each folder holds one JSON file per resource,
// named after its handle, so parallel branches add fixtures without touching the same file.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import { jpegSize, type Size } from './jpeg-size.ts';
import {
  blogSchema,
  cartSchema,
  collectionSchema,
  customerSchema,
  menusSchema,
  pageSchema,
  productSchema,
  shopSchema,
  type BlogFixture,
  type CartFixture,
  type CollectionFixture,
  type CustomerFixture,
  type MenusFixture,
  type PageFixture,
  type ProductFixture,
  type ShopFixture,
} from './schema.ts';

export const FIXTURES_DIR = path.resolve(import.meta.dirname, '../../../fixtures');

export interface Fixtures {
  shop: ShopFixture;
  menus: MenusFixture;
  products: Map<string, ProductFixture>;
  collections: Map<string, CollectionFixture>;
  carts: Map<string, CartFixture>;
  customers: Map<string, CustomerFixture>;
  blogs: Map<string, BlogFixture>;
  pages: Map<string, PageFixture>;
  imageSizes: Map<string, Size>;
}

export class FixtureError extends Error {
  constructor(file: string, detail: string) {
    super(`fixtures/${file}: ${detail}`);
    this.name = 'FixtureError';
  }
}

function parseFile<T>(root: string, file: string, schema: z.ZodType<T>): T {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  } catch (error) {
    throw new FixtureError(file, error instanceof Error ? error.message : 'unreadable');
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    throw new FixtureError(file, issues.join('; '));
  }
  return result.data;
}

/** Reads every <name>.json in a folder; the file name must match the handle inside when there is one. */
function parseFolder<T>(root: string, folder: string, schema: z.ZodType<T>, handleOf?: (item: T) => string) {
  const items = new Map<string, T>();
  for (const file of readdirSync(path.join(root, folder))
    .filter((name) => name.endsWith('.json'))
    .sort()) {
    const name = file.slice(0, -'.json'.length);
    const item = parseFile(root, `${folder}/${file}`, schema);
    if (handleOf && handleOf(item) !== name) {
      throw new FixtureError(`${folder}/${file}`, `handle "${handleOf(item)}" should match the file name "${name}"`);
    }
    items.set(name, item);
  }
  return items;
}

function readImageSizes(root: string): Map<string, Size> {
  const sizes = new Map<string, Size>();
  for (const file of readdirSync(path.join(root, 'images')).filter((name) => name.endsWith('.jpg'))) {
    sizes.set(file, jpegSize(readFileSync(path.join(root, 'images', file)), file));
  }
  return sizes;
}

function checkReferences(fixtures: Fixtures): void {
  const imageFiles = (refs: { file: string }[], owner: string) => {
    for (const ref of refs) {
      if (!fixtures.imageSizes.has(ref.file))
        throw new FixtureError(owner, `image ${ref.file} is not in fixtures/images`);
    }
  };
  for (const [name, product] of fixtures.products) imageFiles(product.images, `products/${name}.json`);
  for (const [name, collection] of fixtures.collections) {
    imageFiles(collection.image ? [collection.image] : [], `collections/${name}.json`);
    for (const handle of collection.products) {
      if (!fixtures.products.has(handle)) throw new FixtureError(`collections/${name}.json`, `no product "${handle}"`);
    }
  }
  for (const [name, blog] of fixtures.blogs)
    imageFiles(
      blog.articles.map((article) => article.image),
      `blogs/${name}.json`,
    );
  for (const [name, cart] of fixtures.carts) {
    for (const item of cart.items) {
      if (!fixtures.products.has(item.product))
        throw new FixtureError(`carts/${name}.json`, `no product "${item.product}"`);
    }
  }
  for (const [name, customer] of fixtures.customers) {
    const allowance = customer.app_allowance;
    if (allowance && !fixtures.collections.has(allowance.collection)) {
      throw new FixtureError(`customers/${name}.json`, `no collection "${allowance.collection}"`);
    }
  }
}

export function loadFixtures(root = FIXTURES_DIR): Fixtures {
  const fixtures: Fixtures = {
    shop: parseFile(root, 'shop.json', shopSchema),
    menus: parseFile(root, 'menus.json', menusSchema),
    products: parseFolder(root, 'products', productSchema, (product) => product.handle),
    collections: parseFolder(root, 'collections', collectionSchema, (collection) => collection.handle),
    carts: parseFolder(root, 'carts', cartSchema),
    customers: parseFolder(root, 'customers', customerSchema),
    blogs: parseFolder(root, 'blogs', blogSchema, (blog) => blog.handle),
    pages: parseFolder(root, 'pages', pageSchema, (page) => page.handle),
    imageSizes: readImageSizes(root),
  };
  checkReferences(fixtures);
  return fixtures;
}
