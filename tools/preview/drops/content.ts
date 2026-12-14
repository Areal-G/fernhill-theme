// Blogs, articles, pages, menus (linklists), customers and search results.
import type { ShopImage } from '../filters/images.ts';
import type { BlogFixture, CustomerFixture, Link, MenusFixture, PageFixture } from '../fixtures/schema.ts';
import { metafields, type ImageFactory, type Metafields, type RequestInfo } from './common.ts';
import type { Collection } from './collection.ts';
import { buildOrders, type Order } from './cart.ts';
import type { Product } from './product.ts';

export interface Article {
  id: number;
  handle: string;
  title: string;
  url: string;
  author: string;
  published_at: string;
  created_at: string;
  image: ShopImage;
  excerpt: string;
  excerpt_or_content: string;
  content: string;
  tags: string[];
  comments_count: number;
  'comments_enabled?': boolean;
  metafields: Metafields;
}

export interface Blog {
  id: number;
  handle: string;
  title: string;
  url: string;
  articles: Article[];
  articles_count: number;
  all_tags: string[];
}

export function buildBlog(fixture: BlogFixture, images: ImageFactory): Blog {
  const url = `/blogs/${fixture.handle}`;
  const articles = fixture.articles.map((article): Article => ({
    id: article.id,
    handle: article.handle,
    title: article.title,
    url: `${url}/${article.handle}`,
    author: article.author,
    published_at: article.published_at,
    created_at: article.published_at,
    image: images.create(article.image),
    excerpt: article.excerpt,
    excerpt_or_content: article.excerpt || article.content,
    content: article.content,
    tags: article.tags,
    comments_count: 0,
    'comments_enabled?': false,
    metafields: metafields(article.metafields),
  }));
  return {
    id: fixture.id,
    handle: fixture.handle,
    title: fixture.title,
    url,
    articles,
    articles_count: articles.length,
    all_tags: [...new Set(articles.flatMap((article) => article.tags))].sort(),
  };
}

export interface Page {
  id: number;
  handle: string;
  title: string;
  url: string;
  content: string;
  template_suffix: string | null;
}

export function buildPage(fixture: PageFixture): Page {
  return { ...fixture, url: `/pages/${fixture.handle}` };
}

export interface MenuLink {
  title: string;
  url: string;
  type: string;
  active: boolean;
  child_active: boolean;
  current: boolean;
  child_current: boolean;
  levels: number;
  links: MenuLink[];
  object: Collection | null;
}

export interface Linklist {
  handle: string;
  title: string;
  levels: number;
  links: MenuLink[];
}

function linkType(url: string): string {
  if (url === '/') return 'frontpage_link';
  if (url.startsWith('/collections/')) return 'collection_link';
  if (url.startsWith('/products/')) return 'product_link';
  if (url.startsWith('/pages/')) return 'page_link';
  if (url.startsWith('/blogs/')) return 'blog_link';
  if (url.startsWith('/policies/')) return 'policy_link';
  if (url.startsWith('/search')) return 'search_link';
  return 'http_link';
}

/**
 * Shopify marks a link active on its own URL and, for a collection, on products viewed inside it
 * (/collections/workwear/products/…). `current` is the exact page.
 */
export function isActive(url: string, path: string): boolean {
  return path === url || (url.startsWith('/collections/') && path.startsWith(`${url}/products/`));
}

function buildLink(link: Link, path: string, collections: Map<string, Collection>): MenuLink {
  const children = link.links.map((child) => buildLink(child, path, collections));
  const collectionHandle = /^\/collections\/([\w-]+)$/.exec(link.url)?.[1];
  return {
    title: link.title,
    url: link.url,
    type: linkType(link.url),
    active: isActive(link.url, path),
    child_active: children.some((child) => child.active || child.child_active),
    current: path === link.url,
    child_current: children.some((child) => child.current || child.child_current),
    levels: children.length === 0 ? 0 : 1 + Math.max(...children.map((child) => child.levels)),
    links: children,
    object: collectionHandle ? (collections.get(collectionHandle) ?? null) : null,
  };
}

export function buildLinklists(
  menus: MenusFixture,
  request: RequestInfo,
  collections: Map<string, Collection>,
): Record<string, Linklist> {
  return Object.fromEntries(
    Object.entries(menus).map(([handle, menu]) => {
      const links = menu.links.map((link) => buildLink(link, request.path, collections));
      const levels = links.length === 0 ? 0 : 1 + Math.max(...links.map((link) => link.levels));
      return [handle, { handle, title: menu.title, levels, links }];
    }),
  );
}

export interface Customer {
  id: number;
  first_name: string;
  last_name: string;
  name: string;
  email: string;
  tags: string[];
  has_account: true;
  orders: Order[];
  orders_count: number;
  total_spent: number;
  addresses: [];
  addresses_count: 0;
  default_address: null;
  phone: null;
  accepts_marketing: false;
}

export function buildCustomer(fixture: CustomerFixture, products: Map<string, Product>): Customer {
  const orders = buildOrders(fixture, products);
  return {
    id: fixture.id,
    first_name: fixture.first_name,
    last_name: fixture.last_name,
    name: `${fixture.first_name} ${fixture.last_name}`,
    email: fixture.email,
    tags: fixture.tags,
    has_account: true,
    orders,
    orders_count: orders.length,
    total_spent: orders.reduce((sum, order) => sum + order.total_price, 0),
    addresses: [],
    addresses_count: 0,
    default_address: null,
    phone: null,
    accepts_marketing: false,
  };
}

export interface Search {
  performed: boolean;
  terms: string;
  results: Product[];
  results_count: number;
  types: string[];
  filters: [];
  sort_by: string;
  default_sort_by: string;
  sort_options: { name: string; value: string }[];
}

/** Matches products whose title, type or tags contain every word of the terms. */
export function buildSearch(terms: string, products: Product[]): Search {
  const words = terms.toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length
    ? products.filter((product) => {
        const text = [product.title, product.type, ...product.tags].join(' ').toLowerCase();
        return words.every((word) => text.includes(word));
      })
    : [];
  return {
    performed: words.length > 0,
    terms,
    results,
    results_count: results.length,
    types: ['product'],
    filters: [],
    sort_by: 'relevance',
    default_sort_by: 'relevance',
    sort_options: [
      { name: 'Relevance', value: 'relevance' },
      { name: 'Price, low to high', value: 'price-ascending' },
      { name: 'Price, high to low', value: 'price-descending' },
    ],
  };
}
