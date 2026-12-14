// A route is one page the preview renders: a theme template, the URL it answers and the fixtures
// it shows. Add a page with one entry in the route file for your area (see docs/CONTRIBUTING.md).
import type { FormState } from '../tags/form.ts';

export interface Route {
  /** Unique name; the page is written to preview/<name>.html and also served at /_/<name>. */
  name: string;
  /** Template to render, as Shopify names it: "index", "product", "collection.staff", "customers/account". */
  template: string;
  /** The storefront URL path; links to it in the preview open this page. */
  path: string;
  /** Query string values, e.g. { page: '2' } or { 'filter.p.product_type': ['Apron', 'Jacket'] }. */
  query?: Record<string, string | string[]>;
  /** The <title>; defaults to the page's resource title or the shop name. */
  title?: string;
  /** Customer fixture name (fixtures/customers/<name>.json); null or left out means signed out. */
  customer?: string | null;
  /** Cart fixture name (fixtures/carts/<name>.json); defaults to "default". */
  cart?: string;
  /** Resource handles for the template's main object. */
  product?: string;
  /** Variant title to select on a product page, e.g. "White / M"; adds ?variant= like Shopify. */
  variant?: string;
  collection?: string;
  page?: string;
  blog?: string;
  /** "blog-handle/article-handle". */
  article?: string;
  /** One of the route's customer's orders by name, e.g. "#1042", for the customers/order template. */
  order?: string;
  /** Search terms for the search template. */
  search?: string;
  /** Preset state for {% form %} by form type, e.g. { customer: { postedSuccessfully: true } }. */
  forms?: Record<string, FormState>;
}

/** Identity helper that gives route files type checking and editor hints. */
export function defineRoutes(routes: Route[]): Route[] {
  return routes;
}
