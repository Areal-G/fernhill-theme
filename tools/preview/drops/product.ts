// Product, variant and option-value drops built from a product fixture. Variants are every
// combination of the option values; `sold_out` marks the combinations that are unavailable.
import { Drop } from 'liquidjs';
import type { ShopImage } from '../filters/images.ts';
import type { ProductFixture } from '../fixtures/schema.ts';
import { metafields, type ImageFactory, type Metafields } from './common.ts';

const DEFAULT_OPTION = 'Title';
const DEFAULT_VALUE = 'Default Title';

export interface Variant {
  id: number;
  title: string;
  options: string[];
  option1: string | null;
  option2: string | null;
  option3: string | null;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  sku: string;
  url: string;
  featured_image: ShopImage | null;
  featured_media: ShopImage | null;
  inventory_management: 'shopify';
  inventory_policy: 'deny';
  inventory_quantity: number;
  requires_shipping: true;
  selected: boolean;
  matched: true;
}

export class OptionValue extends Drop {
  constructor(
    readonly id: number,
    readonly name: string,
    readonly available: boolean,
    readonly selected: boolean,
    readonly swatch: { color: string; image: null } | null,
    readonly variant: Variant | null,
    readonly product_url: string,
  ) {
    super();
  }

  override valueOf(): string {
    return this.name;
  }
}

export interface ProductOption {
  name: string;
  position: number;
  values: OptionValue[];
  selected_value: string | null;
}

export interface Product {
  id: number;
  handle: string;
  title: string;
  url: string;
  vendor: string;
  type: string;
  tags: string[];
  description: string;
  content: string;
  created_at: string;
  published_at: string;
  price: number;
  price_min: number;
  price_max: number;
  price_varies: boolean;
  compare_at_price: number | null;
  compare_at_price_min: number;
  compare_at_price_max: number;
  compare_at_price_varies: boolean;
  available: boolean;
  featured_image: ShopImage | null;
  featured_media: ShopImage | null;
  images: ShopImage[];
  media: ShopImage[];
  options: string[];
  options_with_values: ProductOption[];
  options_by_name: Record<string, ProductOption>;
  has_only_default_variant: boolean;
  variants: Variant[];
  first_available_variant: Variant | null;
  selected_variant: Variant | null;
  selected_or_first_available_variant: Variant | null;
  collections: unknown[];
  metafields: Metafields;
  template_suffix: string | null;
  requires_selling_plan: false;
  selling_plan_groups: [];
}

function combinations(values: string[][]): string[][] {
  return values.reduce<string[][]>(
    (rows, optionValues) => rows.flatMap((row) => optionValues.map((value) => [...row, value])),
    [[]],
  );
}

function isSoldOut(fixture: ProductFixture, options: string[]): boolean {
  return fixture.sold_out.some((rule) =>
    Object.entries(rule).every(([name, value]) => {
      const index = fixture.options.findIndex((option) => option.name === name);
      if (index === -1) throw new Error(`Product ${fixture.handle}: sold_out names an unknown option "${name}"`);
      return options[index] === value;
    }),
  );
}

export function productUrl(handle: string): string {
  return `/products/${handle}`;
}

export function buildProduct(fixture: ProductFixture, images: ImageFactory, selectedVariantId?: number): Product {
  const url = productUrl(fixture.handle);
  const productImages = fixture.images.map((ref) => images.create(ref));
  const featured = productImages[0] ?? null;
  const optionNames = fixture.options.length > 0 ? fixture.options.map((option) => option.name) : [DEFAULT_OPTION];
  const optionValues =
    fixture.options.length > 0
      ? fixture.options.map((option) => option.values.map((value) => value.name))
      : [[DEFAULT_VALUE]];

  const variants: Variant[] = combinations(optionValues).map((options, index) => ({
    id: fixture.id * 1000 + index + 1,
    title: options.join(' / '),
    options,
    option1: options[0] ?? null,
    option2: options[1] ?? null,
    option3: options[2] ?? null,
    price: fixture.price,
    compare_at_price: fixture.compare_at_price,
    available: !isSoldOut(fixture, options),
    sku: `${fixture.handle}-${String(index + 1).padStart(2, '0')}`.toUpperCase(),
    url: `${url}?variant=${fixture.id * 1000 + index + 1}`,
    featured_image: featured,
    featured_media: featured,
    inventory_management: 'shopify',
    inventory_policy: 'deny',
    inventory_quantity: isSoldOut(fixture, options) ? 0 : 12,
    requires_shipping: true,
    selected: false,
    matched: true,
  }));

  const selected = selectedVariantId === undefined ? null : (variants.find((v) => v.id === selectedVariantId) ?? null);
  if (selectedVariantId !== undefined && !selected) {
    throw new Error(`Product ${fixture.handle} has no variant ${selectedVariantId}`);
  }
  if (selected) selected.selected = true;
  const firstAvailable = variants.find((variant) => variant.available) ?? null;
  const current = selected ?? firstAvailable ?? variants[0] ?? null;

  let optionValueId = fixture.id * 100;
  const optionsWithValues: ProductOption[] = optionNames.map((name, position) => {
    const values = (optionValues[position] ?? []).map((value) => {
      // Shopify marks a value available when the variant with it and the other current choices is available.
      const wanted = current ? current.options.map((choice, index) => (index === position ? value : choice)) : [value];
      const variant = variants.find((candidate) => candidate.options.join('\u0000') === wanted.join('\u0000')) ?? null;
      const colour = fixture.options[position]?.values.find((entry) => entry.name === value)?.swatch;
      optionValueId += 1;
      return new OptionValue(
        optionValueId,
        value,
        variant?.available ?? false,
        current?.options[position] === value,
        colour ? { color: colour, image: null } : null,
        variant,
        variant?.url ?? url,
      );
    });
    return { name, position: position + 1, values, selected_value: current?.options[position] ?? null };
  });

  const prices = variants.map((variant) => variant.price);
  const compareAt = variants.map((variant) => variant.compare_at_price ?? 0);
  return {
    id: fixture.id,
    handle: fixture.handle,
    title: fixture.title,
    url,
    vendor: fixture.vendor,
    type: fixture.type,
    tags: fixture.tags,
    description: fixture.description,
    content: fixture.description,
    created_at: fixture.created_at,
    published_at: fixture.created_at,
    price: Math.min(...prices),
    price_min: Math.min(...prices),
    price_max: Math.max(...prices),
    price_varies: Math.min(...prices) !== Math.max(...prices),
    compare_at_price: fixture.compare_at_price,
    compare_at_price_min: Math.min(...compareAt),
    compare_at_price_max: Math.max(...compareAt),
    compare_at_price_varies: Math.min(...compareAt) !== Math.max(...compareAt),
    available: variants.some((variant) => variant.available),
    featured_image: featured,
    featured_media: featured,
    images: productImages,
    media: productImages,
    options: optionNames,
    options_with_values: optionsWithValues,
    options_by_name: Object.fromEntries(optionsWithValues.map((option) => [option.name.toLowerCase(), option])),
    has_only_default_variant: fixture.options.length === 0,
    variants,
    first_available_variant: firstAvailable,
    selected_variant: selected,
    selected_or_first_available_variant: current,
    collections: [],
    metafields: metafields(fixture.metafields),
    template_suffix: fixture.template_suffix,
    requires_selling_plan: false,
    selling_plan_groups: [],
  };
}

/** Finds the variant with these option values, in option order; [] means the only variant. */
export function findVariant(product: Product, options: string[]): Variant {
  const wanted = options.length === 0 ? [DEFAULT_VALUE] : options;
  const variant = product.variants.find((candidate) => candidate.options.join('\u0000') === wanted.join('\u0000'));
  if (!variant) throw new Error(`Product ${product.handle} has no variant "${wanted.join(' / ')}"`);
  return variant;
}
