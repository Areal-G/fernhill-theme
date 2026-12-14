import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { readSchema } from '../../../tools/preview/schema.ts';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';
import { renderPage, squish } from '../support/theme.ts';

const workwear: Route = {
  name: 'collection',
  template: 'collection',
  path: '/collections/workwear',
  collection: 'workwear',
};

/** The main section of a rendered page, so header and footer links never satisfy an assertion. */
async function main(route: Partial<Route> = {}) {
  const html = squish(await renderPage({ ...workwear, ...route }));
  const start = html.indexOf('<main');
  const end = html.indexOf('</main>');
  expect(start, 'main element').toBeGreaterThan(-1);
  return html.slice(start, end);
}

function count(html: string, pattern: RegExp): number {
  return html.match(pattern)?.length ?? 0;
}

describe('collection page', () => {
  it('shows the title, description and breadcrumbs', async () => {
    const html = await main();
    expect(html).toContain('<h1 class="heading heading--lg">Workwear</h1>');
    expect(html).toContain('Every piece is repaired free for a year.');
    expect(html).toContain(
      '<nav class="breadcrumbs" aria-label="Breadcrumbs"><ol class="breadcrumbs__list" role="list"><li class="breadcrumbs__item"><a href="/" class="breadcrumbs__link">Home</a></li><li class="breadcrumbs__item" aria-current="page">Workwear</li></ol></nav>',
    );
  });

  it('links product types as shortcuts, with All current when no type is chosen', async () => {
    const html = await main();
    expect(html).toContain('<nav class="collection__types" aria-label="Product types">');
    expect(html).toContain('<a href="/collections/workwear" class="pill" data-facets-link aria-current="page">All</a>');
    expect(html).toContain(
      '<a href="/collections/workwear?filter.p.product_type=Jacket" class="pill" data-facets-link>Jackets</a>',
    );
    // The section shows four types at most, as on board S2.
    expect(html).toContain('>Headwear</a>');
    expect(html).not.toContain('product_type=Scarf" class="pill"');
  });

  it('marks the chosen type and keeps the sort in the shortcuts', async () => {
    const html = await main({ query: { 'filter.p.product_type': 'Jacket', sort_by: 'price-ascending' } });
    expect(html).toContain(
      '<a href="/collections/workwear?sort_by=price-ascending" class="pill" data-facets-link>All</a>',
    );
    expect(html).toContain(
      '<a href="/collections/workwear?filter.p.product_type=Jacket&sort_by=price-ascending" class="pill" data-facets-link aria-current="page">Jackets</a>',
    );
  });

  it('counts the products in a live region and sorts with a labelled select', async () => {
    const html = await main();
    expect(html).toContain('<p class="collection__count" role="status" data-facets-region="count">48 products</p>');
    expect(html).toContain(
      '<label class="collection__sort-label" for="SortBy-template--collection__main">Sort:</label>',
    );
    expect(html).toContain('<option value="best-selling" selected>Best selling</option>');
    expect(count(html, /<option /g)).toBe(8);
  });

  it('is a GET form for the collection that works without JavaScript', async () => {
    const html = await main();
    expect(html).toContain(
      '<form id="FacetsForm-template--collection__main" class="collection__form" action="/collections/workwear" method="get">',
    );
    expect(html).toContain(
      '<select id="SortBy-template--collection__main" class="collection__sort-select" name="sort_by">',
    );
    expect(html).toContain('<button type="submit" class="button button--light collection__sort-submit">Sort</button>');
    expect(html).toContain(
      '<button type="submit" class="button button--dark button--full facets__apply">Show results</button>',
    );
    expect(html).toContain('<script src="/assets/collection-facets.js" type="module" defer></script>');
  });

  it('keeps the phone filter toggle hidden until the drawer script shows it', async () => {
    const html = await main();
    expect(html).toContain(
      '<button id="FacetsToggle-template--collection__main" type="button" class="collection__filter-toggle pill" aria-controls="FacetsDrawer-template--collection__main" aria-expanded="false" data-facets-region="toggle" hidden>Filters</button>',
    );
    expect(html).toContain(
      '<facets-drawer id="FacetsDrawer-template--collection__main" class="facets" role="region" aria-labelledby="FacetsHeading-template--collection__main">',
    );
  });

  it('renders six product cards per page with the first row loaded eagerly', async () => {
    const html = await main();
    expect(count(html, /class="product-card"/g)).toBe(6);
    expect(count(html, /loading="eager"/g)).toBe(3);
    expect(html).toContain(
      '<a href="/products/classic-chef-jacket" class="product-card__link card-link">Classic chef jacket</a>',
    );
    expect(html).toContain(
      '<h2 id="ProductsHeading-template--collection__main" class="visually-hidden" tabindex="-1" data-facets-focus>Products</h2>',
    );
  });

  it('accepts app blocks', () => {
    const file = 'sections/main-collection.liquid';
    const schema = readSchema(readFileSync(path.join(REPO_ROOT, file), 'utf8'), file);
    expect(schema.blocks.map((block) => block.type)).toEqual(['@app']);
  });
});

describe('collection filters', () => {
  it('lists product types as checkboxes with their counts', async () => {
    const html = await main();
    expect(html).toContain(
      '<input id="Facet-template--collection__main-1-1" class="facets__input" type="checkbox" name="filter.p.product_type" value="Jacket">',
    );
    expect(html).toContain(
      '<span class="facets__label">Jackets</span><span class="facets__count" aria-hidden="true">14</span><span class="visually-hidden">(14 products)</span>',
    );
  });

  it('shows the size filter as chips', async () => {
    const html = await main();
    expect(html).toContain('<ul class="facets__values facets__values--chips" role="list">');
    expect(html).toContain(
      '<input id="Facet-template--collection__main-2-3" class="facets__input visually-hidden" type="checkbox" name="filter.v.option.size" value="M"><span class="facets__chip">M</span>',
    );
  });

  it('draws swatch filters in their colour with a hidden name', async () => {
    const html = await main();
    expect(html).toContain(
      '<label class="facets__option facets__option--swatch" for="Facet-template--collection__main-3-3" style="--swatch-color: #9fb39c">',
    );
    expect(html).toContain(
      '<span class="swatch facets__swatch" aria-hidden="true"></span><span class="visually-hidden">Sage</span>',
    );
  });

  it('offers a price range from zero to the highest price', async () => {
    const html = await main();
    expect(html).toContain(
      '<span class="visually-hidden">Lowest price</span><span class="facets__currency" aria-hidden="true">$</span>',
    );
    expect(html).toContain('name="filter.v.price.gte" value="" placeholder="0" min="0" max="120"');
    expect(html).toContain('name="filter.v.price.lte" value="" placeholder="120" min="0" max="120"');
  });

  it('groups each filter in a details element with a legend', async () => {
    const html = await main();
    expect(count(html, /<details id="Facet-template--collection__main-\d" class="facets__group" open>/g)).toBe(4);
    expect(html).toContain('<legend class="visually-hidden">Colour</legend>');
  });

  it('shows no active filters on the plain collection', async () => {
    const html = await main();
    expect(html).toContain('<div class="collection__active" data-facets-region="active"></div>');
  });
});

describe('collection with active filters', () => {
  const filtered = {
    query: {
      'filter.p.product_type': 'Jacket',
      'filter.v.option.size': ['M', 'L'],
      'filter.v.option.colour': 'Sage',
      'filter.v.price.gte': '20',
      'filter.v.price.lte': '80',
      sort_by: 'price-ascending',
    },
  };

  it('checks the chosen values and fills the price fields', async () => {
    const html = await main(filtered);
    expect(html).toContain('name="filter.p.product_type" value="Jacket" checked>');
    expect(html).toContain('name="filter.v.option.size" value="M" checked>');
    expect(html).toContain('name="filter.v.option.size" value="L" checked>');
    expect(html).toContain('name="filter.v.option.size" value="XL">');
    expect(html).toContain('name="filter.v.option.colour" value="Sage" checked>');
    expect(html).toContain('name="filter.v.price.gte" value="20"');
    expect(html).toContain('name="filter.v.price.lte" value="80"');
    expect(html).toContain('<option value="price-ascending" selected>Price, low to high</option>');
  });

  it('lists each active filter as a pill that removes it', async () => {
    const html = await main(filtered);
    expect(html).toContain('<ul class="collection__active-list" role="list" aria-label="Active filters">');
    expect(html).toContain(
      '<a href="/collections/workwear?filter.v.option.size=M&filter.v.option.size=L&filter.v.option.colour=Sage&filter.v.price.gte=20&filter.v.price.lte=80&sort_by=price-ascending" class="pill collection__active-pill" data-facets-link><span class="visually-hidden">Remove filter:</span> Jackets',
    );
    expect(html).toContain(
      'href="/collections/workwear?filter.p.product_type=Jacket&filter.v.option.size=L&filter.v.option.colour=Sage&filter.v.price.gte=20&filter.v.price.lte=80&sort_by=price-ascending" class="pill collection__active-pill" data-facets-link><span class="visually-hidden">Remove filter:</span> M',
    );
    expect(html).toContain('<span class="visually-hidden">Remove filter:</span> $20 to $80');
    expect(count(html, /class="pill collection__active-pill"/g)).toBe(5);
  });

  it('clears every filter but keeps the sort', async () => {
    const html = await main(filtered);
    expect(html).toContain(
      '<a href="/collections/workwear?sort_by=price-ascending" class="collection__active-clear" data-facets-link>Clear all</a>',
    );
    expect(html).toContain(
      '<a href="/collections/workwear?sort_by=price-ascending" class="facets__clear" data-facets-link>',
    );
  });

  it('counts the active filters on the phone toggle', async () => {
    const html = await main(filtered);
    expect(html).toContain('data-facets-region="toggle" hidden>Filters (5)</button>');
  });

  it('names a price range open at either end', async () => {
    const upTo = await main({ query: { 'filter.v.price.lte': '80' } });
    expect(upTo).toContain('<span class="visually-hidden">Remove filter:</span> Up to $80');
    const from = await main({ query: { 'filter.v.price.gte': '25.5' } });
    expect(from).toContain('<span class="visually-hidden">Remove filter:</span> From $25.50');
    expect(from).toContain('name="filter.v.price.gte" value="25.50"');
  });

  it('keeps the filters in the page links', async () => {
    const html = await main(filtered);
    expect(html).toContain(
      'href="/collections/workwear?filter.p.product_type=Jacket&filter.v.option.size=M&filter.v.option.size=L&filter.v.option.colour=Sage&filter.v.price.gte=20&filter.v.price.lte=80&sort_by=price-ascending&page=2"',
    );
  });
});

describe('empty collection', () => {
  const giftSets = { path: '/collections/gift-sets', collection: 'gift-sets' };

  it('says the collection is empty', async () => {
    const html = await main(giftSets);
    expect(html).toContain('<p class="collection__count" role="status" data-facets-region="count">0 products</p>');
    expect(html).toContain('<p class="collection__empty">There\'s nothing in this collection yet.</p>');
    expect(html).not.toContain('class="product-grid"');
    expect(html).not.toContain('class="pagination"');
  });

  it('offers to clear the filters when nothing matches them', async () => {
    const html = await main({ ...giftSets, query: { 'filter.v.price.lte': '10' } });
    expect(html).toContain(
      '<div class="collection__empty"><p>No products match these filters.</p><a href="/collections/gift-sets" class="link" data-facets-link>Clear all</a></div>',
    );
  });

  it('shows no type shortcuts without a product type filter', async () => {
    expect(await main(giftSets)).not.toContain('collection__types');
  });
});

describe('collection pagination', () => {
  it('links the next pages and skips the middle on page 1', async () => {
    const html = await main();
    expect(html).toContain('<nav class="pagination" aria-label="Pages">');
    expect(html).toContain(
      '<span class="pagination__link pagination__link--current" aria-current="page"><span class="visually-hidden">Page 1</span><span aria-hidden="true">1</span></span>',
    );
    expect(html).toContain(
      '<a href="/collections/workwear?page=2" class="pagination__link" aria-label="Page 2" data-facets-link>2</a>',
    );
    expect(html).toContain('<span class="pagination__link pagination__link--gap" aria-hidden="true">…</span>');
    expect(html).toContain('aria-label="Page 8" data-facets-link>8</a>');
    expect(html).toContain('class="pagination__link pagination__link--next" aria-label="Next page"');
    expect(html).not.toContain('pagination__link--previous');
    expect(html).toContain('<svg class="icon icon--chevron-right"');
  });

  it('links back to page 1 from page 2', async () => {
    const html = await main({ query: { page: '2' } });
    expect(html).toContain(
      '<a href="/collections/workwear?page=1" class="pagination__link pagination__link--previous" aria-label="Previous page" data-facets-link>',
    );
    expect(html).toContain('<svg class="icon icon--chevron-left"');
    expect(html).toContain('<span class="visually-hidden">Page 2</span>');
    expect(html).toContain('aria-label="Page 4" data-facets-link>4</a>');
    expect(count(html, /loading="eager"/g)).toBe(0);
  });

  it('has no next link on the last page', async () => {
    const html = await main({ query: { page: '8' } });
    expect(html).toContain('<span class="visually-hidden">Page 8</span>');
    expect(html).toContain('pagination__link--previous');
    expect(html).not.toContain('pagination__link--next');
  });

  it('prints no page links when everything fits on one page', async () => {
    const html = await main({ path: '/collections/best-sellers', collection: 'best-sellers' });
    expect(count(html, /class="product-card"/g)).toBe(4);
    expect(html).not.toContain('class="pagination"');
  });
});
