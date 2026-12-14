import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../../tools/preview/fixtures/load.ts';
import { buildStore } from '../../../tools/preview/drops/store.ts';
import { isActive } from '../../../tools/preview/drops/content.ts';
import type { ListFilter } from '../../../tools/preview/drops/collection.ts';

const fixtures = loadFixtures();
const store = (path = '/', query = '') => buildStore(fixtures, { path, query: new URLSearchParams(query) });

describe('products', () => {
  const jacket = store().products.get('classic-chef-jacket');

  it('has a variant for each colour and size', () => {
    expect(jacket?.variants).toHaveLength(24);
    expect(jacket?.variants[0]?.title).toBe('White / XS');
    expect(jacket?.options).toEqual(['Colour', 'Size']);
  });

  it('marks 3XL sold out in every colour', () => {
    const soldOut = jacket?.variants.filter((variant) => !variant.available).map((variant) => variant.title);
    expect(soldOut).toEqual(['White / 3XL', 'Black / 3XL', 'Sage / 3XL']);
  });

  it('reports option value availability for the current choice', () => {
    const sizes = jacket?.options_with_values[1]?.values ?? [];
    expect(sizes.find((value) => value.name === '3XL')?.available).toBe(false);
    expect(sizes.find((value) => value.name === 'M')?.available).toBe(true);
    expect(sizes[0]?.selected).toBe(true);
  });

  it('carries colour swatches', () => {
    const colours = jacket?.options_with_values[0]?.values ?? [];
    expect(colours.map((value) => value.swatch?.color)).toEqual(['#f7f5f0', '#232323', '#9fb39c']);
  });

  it('selects a variant from the URL', () => {
    const variantId = jacket?.variants.find((variant) => variant.title === 'White / M')?.id ?? 0;
    const selected = store().productWithVariant('classic-chef-jacket', variantId);
    expect(selected.selected_or_first_available_variant?.title).toBe('White / M');
    expect(selected.options_with_values[1]?.selected_value).toBe('M');
    expect(() => store().productWithVariant('classic-chef-jacket', 1)).toThrow('has no variant 1');
  });

  it('gives products without options the default variant', () => {
    const pan = store().products.get('cast-iron-pan-26-cm');
    expect(pan?.has_only_default_variant).toBe(true);
    expect(pan?.variants.map((variant) => variant.title)).toEqual(['Default Title']);
  });

  it('knows its collections, so cards can tell staff-only products', () => {
    const staffJacket = store().products.get('fernhill-staff-jacket');
    expect(staffJacket?.collections.map((collection) => (collection as { handle: string }).handle)).toContain(
      'staff-uniforms',
    );
  });

  it('prints metafields as their value', () => {
    expect(String(jacket?.metafields.custom?.subtitle?.valueOf())).toBe('Cotton twill · XS to 4XL');
  });

  it('reports sale prices', () => {
    const denim = store().products.get('denim-bib-apron');
    expect([denim?.price, denim?.compare_at_price]).toEqual([3400, 4200]);
  });
});

describe('collections', () => {
  it('fills to the count on the board, so pagination has 8 pages of 6', () => {
    const workwear = store().collections.get('workwear');
    expect(workwear?.products_count).toBe(48);
    expect(workwear?.products[6]?.handle).toBe('classic-chef-jacket');
  });

  it('marks the staff collection by its template suffix', () => {
    expect(store().collections.get('staff-uniforms')?.template_suffix).toBe('staff');
  });

  it('reflects active filters and builds add and remove links', () => {
    const workwear = store('/collections/workwear', 'filter.p.product_type=Apron&page=2').collections.get('workwear');
    const type = workwear?.filters[0] as ListFilter;
    const aprons = type.values.find((value) => value.value === 'Apron');
    const jackets = type.values.find((value) => value.value === 'Jacket');
    expect(aprons?.active).toBe(true);
    expect(type.active_values).toHaveLength(1);
    expect(aprons?.url_to_remove).toBe('/collections/workwear');
    expect(jackets?.url_to_add).toBe('/collections/workwear?filter.p.product_type=Apron&filter.p.product_type=Jacket');
    expect(type.url_to_remove).toBe('/collections/workwear');
  });

  it('reads price filters in dollars and sort order from the query', () => {
    const workwear = store('/collections/workwear', 'filter.v.price.lte=120&sort_by=price-ascending').collections.get(
      'workwear',
    );
    const price = workwear?.filters[3];
    expect(price?.type === 'price_range' ? price.max_value.value : undefined).toBe(12000);
    expect(workwear?.sort_by).toBe('price-ascending');
    expect(store('/collections/workwear', 'sort_by=nonsense').collections.get('workwear')?.sort_by).toBe(
      'best-selling',
    );
  });
});

describe('carts', () => {
  it('totals the staff bag: four caps and a scarf', () => {
    const cart = store().cart('staff-bag');
    expect(cart.item_count).toBe(5);
    expect(cart.items.map((item) => [item.product.title, item.variant.title, item.final_line_price])).toEqual([
      ['Line cook cap', 'Washed grey / One size', 7200],
      ['Wool scarf', 'Oatmeal / One size', 3000],
    ]);
    expect(cart.total_price).toBe(10200);
  });

  it('is empty when asked', () => {
    expect(store().cart('empty')).toMatchObject({ item_count: 0, items: [], total_price: 0 });
  });

  it('names a missing cart fixture', () => {
    expect(() => store().cart('nope')).toThrow('No cart fixture "nope" (fixtures/carts/nope.json)');
  });
});

describe('customers', () => {
  it('is null when signed out', () => {
    expect(store().customer(null)).toBeNull();
  });

  it('tags the staff customer and totals the orders', () => {
    const staff = store().customer('staff');
    expect(staff?.tags).toContain('staff-store');
    expect(staff?.orders[0]?.total_price).toBe(5200 * 2 + 3800);
    expect(store().allowance('staff')?.remaining_cents).toBe(17700);
    expect(store().allowance('regular')).toBeNull();
  });
});

describe('menus', () => {
  it('marks the current link and collection products as active', () => {
    expect(isActive('/collections/workwear', '/collections/workwear')).toBe(true);
    expect(isActive('/collections/workwear', '/collections/workwear/products/wool-scarf')).toBe(true);
    expect(isActive('/collections/workwear', '/products/wool-scarf')).toBe(false);
    const links = store('/collections/workwear').linklists['main-menu']?.links ?? [];
    expect(links.filter((link) => link.active).map((link) => link.title)).toEqual(['Workwear']);
    expect(links[1]?.object?.title).toBe('Workwear');
  });
});

describe('search', () => {
  it('matches every word against titles, types and tags', () => {
    expect(
      store()
        .search('apron')
        .results.map((product) => product.handle),
    ).toEqual(['denim-bib-apron', 'staff-bib-apron', 'waxed-bib-apron']);
    expect(store().search('').performed).toBe(false);
  });
});
