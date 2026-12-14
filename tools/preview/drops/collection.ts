// Collection drops with Shopify's storefront filters and sort options. The preview does not filter
// or sort the products; it reflects the request in the filter state and links, which is what the
// templates render.
import type { ShopImage } from '../filters/images.ts';
import type { CollectionFixture } from '../fixtures/schema.ts';
import type { ImageFactory, RequestInfo } from './common.ts';
import type { Product } from './product.ts';

export const SORT_OPTIONS = [
  { name: 'Featured', value: 'manual' },
  { name: 'Best selling', value: 'best-selling' },
  { name: 'Alphabetically, A-Z', value: 'title-ascending' },
  { name: 'Alphabetically, Z-A', value: 'title-descending' },
  { name: 'Price, low to high', value: 'price-ascending' },
  { name: 'Price, high to low', value: 'price-descending' },
  { name: 'Date, old to new', value: 'created-ascending' },
  { name: 'Date, new to old', value: 'created-descending' },
] as const;

export interface FilterValue {
  label: string;
  value: string;
  count: number;
  active: boolean;
  param_name: string;
  url_to_add: string;
  url_to_remove: string;
  swatch: { color: string; image: null } | null;
}

export interface ListFilter {
  type: 'list';
  label: string;
  param_name: string;
  presentation: 'text' | 'swatch';
  values: FilterValue[];
  active_values: FilterValue[];
  inactive_values: FilterValue[];
  url_to_remove: string;
}

export interface PriceFilter {
  type: 'price_range';
  label: string;
  param_name: string;
  presentation: null;
  min_value: { param_name: string; value: number | null };
  max_value: { param_name: string; value: number | null };
  range_max: number;
  active_values: [];
  url_to_remove: string;
}

export type Filter = ListFilter | PriceFilter;

export interface Collection {
  id: number;
  handle: string;
  title: string;
  url: string;
  description: string;
  image: ShopImage | null;
  featured_image: ShopImage | null;
  products: Product[];
  products_count: number;
  all_products_count: number;
  template_suffix: string | null;
  default_sort_by: string;
  sort_by: string;
  sort_options: { name: string; value: string }[];
  filters: Filter[];
  all_types: string[];
  all_vendors: string[];
  all_tags: string[];
  metafields: Record<string, never>;
}

function urlWith(base: string, query: URLSearchParams): string {
  const params = new URLSearchParams(query);
  params.delete('page');
  const text = params.toString();
  return text ? `${base}?${text}` : base;
}

function withoutValue(query: URLSearchParams, name: string, value?: string): URLSearchParams {
  const next = new URLSearchParams();
  for (const [key, current] of query) {
    if (key === name && (value === undefined || current === value)) continue;
    next.append(key, current);
  }
  return next;
}

function cents(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : null;
}

export function buildFilters(fixture: CollectionFixture, base: string, request: RequestInfo): Filter[] {
  return fixture.filters.map((filter): Filter => {
    switch (filter.type) {
      case 'list': {
        const values = filter.values.map((value): FilterValue => {
          const active = request.query.getAll(filter.param_name).includes(value.value);
          const added = new URLSearchParams(request.query);
          if (!active) added.append(filter.param_name, value.value);
          return {
            label: value.label,
            value: value.value,
            count: value.count,
            active,
            param_name: filter.param_name,
            url_to_add: urlWith(base, added),
            url_to_remove: urlWith(base, withoutValue(request.query, filter.param_name, value.value)),
            swatch: value.swatch ? { color: value.swatch, image: null } : null,
          };
        });
        return {
          type: 'list',
          label: filter.label,
          param_name: filter.param_name,
          presentation: filter.presentation,
          values,
          active_values: values.filter((value) => value.active),
          inactive_values: values.filter((value) => !value.active),
          url_to_remove: urlWith(base, withoutValue(request.query, filter.param_name)),
        };
      }
      case 'price_range': {
        const gte = `${filter.param_name}.gte`;
        const lte = `${filter.param_name}.lte`;
        return {
          type: 'price_range',
          label: filter.label,
          param_name: filter.param_name,
          presentation: null,
          min_value: { param_name: gte, value: cents(request.query.get(gte)) },
          max_value: { param_name: lte, value: cents(request.query.get(lte)) },
          range_max: filter.range_max,
          active_values: [],
          url_to_remove: urlWith(base, withoutValue(withoutValue(request.query, gte), lte)),
        };
      }
    }
  });
}

export function collectionUrl(handle: string): string {
  return `/collections/${handle}`;
}

export function buildCollection(
  fixture: CollectionFixture,
  products: Map<string, Product>,
  images: ImageFactory,
  request: RequestInfo,
): Collection {
  const url = collectionUrl(fixture.handle);
  const listed = fixture.products.map((handle) => {
    const product = products.get(handle);
    if (!product) throw new Error(`Collection ${fixture.handle} lists an unknown product "${handle}"`);
    return product;
  });
  const total = Math.max(fixture.fill_to ?? listed.length, listed.length);
  const filled = listed.length === 0 ? [] : Array.from({ length: total }, (_, index) => listed[index % listed.length]);
  const all = filled.filter((product): product is Product => product !== undefined);
  const image = fixture.image ? images.create(fixture.image) : null;
  const sortBy = request.query.get('sort_by');

  return {
    id: fixture.id,
    handle: fixture.handle,
    title: fixture.title,
    url,
    description: fixture.description,
    image,
    featured_image: image ?? listed[0]?.featured_image ?? null,
    products: all,
    products_count: all.length,
    all_products_count: all.length,
    template_suffix: fixture.template_suffix,
    default_sort_by: fixture.default_sort_by,
    sort_by: sortBy && SORT_OPTIONS.some((option) => option.value === sortBy) ? sortBy : fixture.default_sort_by,
    sort_options: SORT_OPTIONS.map((option) => ({ ...option })),
    filters: request.path === url ? buildFilters(fixture, url, request) : buildFilters(fixture, url, emptyRequest(url)),
    all_types: [...new Set(listed.map((product) => product.type))].sort(),
    all_vendors: [...new Set(listed.map((product) => product.vendor))].sort(),
    all_tags: [...new Set(listed.flatMap((product) => product.tags))].sort(),
    metafields: {},
  };
}

function emptyRequest(path: string): RequestInfo {
  return { path, query: new URLSearchParams() };
}
