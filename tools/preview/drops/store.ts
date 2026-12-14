// Turns the validated fixtures into the Liquid objects for one request. Built per page, because
// link states, filters and the selected variant depend on the URL.
import type { Fixtures } from '../fixtures/load.ts';
import type { AllowanceFixture } from '../fixtures/schema.ts';
import { buildCart, type Cart } from './cart.ts';
import { buildCollection, type Collection } from './collection.ts';
import { ImageFactory, type RequestInfo } from './common.ts';
import {
  buildBlog,
  buildCustomer,
  buildLinklists,
  buildPage,
  buildSearch,
  type Blog,
  type Customer,
  type Linklist,
  type Page,
  type Search,
} from './content.ts';
import { buildProduct, type Product } from './product.ts';

export interface Shop {
  name: string;
  description: string;
  url: string;
  secure_url: string;
  domain: string;
  permanent_domain: string;
  email: string;
  currency: string;
  money_format: string;
  money_with_currency_format: string;
  locale: string;
  products_count: number;
  collections_count: number;
  types: string[];
  vendors: string[];
}

export interface Store {
  shop: Shop;
  images: ImageFactory;
  products: Map<string, Product>;
  collections: Map<string, Collection>;
  blogs: Map<string, Blog>;
  pages: Map<string, Page>;
  linklists: Record<string, Linklist>;
  cart: (name: string) => Cart;
  customer: (name: string | null) => Customer | null;
  allowance: (name: string | null) => AllowanceFixture | null;
  search: (terms: string) => Search;
  /** The product with a variant chosen through ?variant=, as on a product page. */
  productWithVariant: (handle: string, variantId: number) => Product;
}

function required<T>(map: Map<string, T>, name: string, kind: string): T {
  const value = map.get(name);
  if (value === undefined) throw new Error(`No ${kind} fixture "${name}" (fixtures/${kind}s/${name}.json)`);
  return value;
}

export function buildStore(fixtures: Fixtures, request: RequestInfo): Store {
  const images = new ImageFactory(fixtures.imageSizes);
  const products = new Map([...fixtures.products].map(([handle, fixture]) => [handle, buildProduct(fixture, images)]));
  const collections = new Map(
    [...fixtures.collections].map(([handle, fixture]) => [handle, buildCollection(fixture, products, images, request)]),
  );
  const collectionsOf = (handle: string) =>
    [...collections.values()].filter((collection) =>
      fixtures.collections.get(collection.handle)?.products.includes(handle),
    );
  for (const product of products.values()) product.collections.push(...collectionsOf(product.handle));

  const shopUrl = fixtures.shop.url.replace(/\/$/, '');
  const shop: Shop = {
    name: fixtures.shop.name,
    description: fixtures.shop.description,
    url: shopUrl,
    secure_url: shopUrl,
    domain: new URL(shopUrl).host,
    permanent_domain: 'fernhill-supply.myshopify.com',
    email: fixtures.shop.email,
    currency: fixtures.shop.currency,
    money_format: fixtures.shop.money_format,
    money_with_currency_format: fixtures.shop.money_with_currency_format,
    locale: fixtures.shop.locale,
    products_count: products.size,
    collections_count: collections.size,
    types: [...new Set([...products.values()].map((product) => product.type))].sort(),
    vendors: [...new Set([...products.values()].map((product) => product.vendor))].sort(),
  };

  return {
    shop,
    images,
    products,
    collections,
    blogs: new Map([...fixtures.blogs].map(([handle, fixture]) => [handle, buildBlog(fixture, images)])),
    pages: new Map([...fixtures.pages].map(([handle, fixture]) => [handle, buildPage(fixture)])),
    linklists: buildLinklists(fixtures.menus, request, collections),
    cart: (name) => buildCart(required(fixtures.carts, name, 'cart'), products, shop.currency),
    customer: (name) =>
      name === null ? null : buildCustomer(required(fixtures.customers, name, 'customer'), products),
    allowance: (name) => (name === null ? null : required(fixtures.customers, name, 'customer').app_allowance),
    search: (terms) => buildSearch(terms, [...products.values()]),
    productWithVariant: (handle, variantId) => {
      const product = buildProduct(required(fixtures.products, handle, 'product'), images, variantId);
      product.collections.push(...collectionsOf(handle));
      return product;
    },
  };
}
