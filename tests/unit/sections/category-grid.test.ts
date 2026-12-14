import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionInput } from '../support/sections.ts';
import { renderInTheme, squish } from '../support/theme.ts';

const grid = async (input: SectionInput) => squish(await renderSection('category-grid', input));

describe('category grid on the home page', () => {
  it('titles the list and links to every category', async () => {
    const html = await homeSection('categories');
    expect(html).toContain(
      '<h2 id="CategoryGrid-template--index__categories" class="heading heading--md">Shop by category</h2>',
    );
    expect(html).toContain('<a href="/collections" class="link">All categories</a>');
    expect(html).toContain(
      '<ul class="category-grid__list" role="list" aria-labelledby="CategoryGrid-template--index__categories">',
    );
    const links = [...html.matchAll(/<a href="([^"]+)" class="category-card">/g)].map((match) => match[1]);
    expect(links).toEqual([
      '/collections/workwear',
      '/collections/kitchen',
      '/collections/coffee',
      '/collections/tools',
    ]);
  });

  it('shows each collection with its photo, title and product count', async () => {
    const html = await homeSection('categories');
    expect(html).toMatch(
      /<span class="category-card__media media"><img src="\/images\/apron\.jpg[^>]*alt=""[^>]*loading="lazy"/,
    );
    expect(html).toContain(
      '<span class="category-card__title">Workwear</span><span class="category-card__count">48 products</span>',
    );
    expect(html).toContain(
      '<span class="category-card__title">Kitchen</span><span class="category-card__count">64 products</span>',
    );
    expect(html).toContain('<span class="category-card__count">18 products</span>');
    expect(html).toContain('<span class="category-card__count">37 products</span>');
  });
});

describe('category grid settings', () => {
  it('lets a block rename the collection and change its photo', async () => {
    const html = await grid({
      blocks: [
        {
          type: 'collection',
          settings: { collection: 'tools', title: 'Knives & boards', image: 'shopify://shop_images/knife.jpg' },
        },
      ],
    });
    expect(html).toContain('<span class="category-card__title">Knives &amp; boards</span>');
    expect(html).toContain('src="/images/knife.jpg');
    expect(html).not.toContain('board.jpg');
  });

  it('counts one product in the singular', async () => {
    const html = await renderInTheme("{{ 'sections.category_grid.products_count' | t: count: 1 }}");
    expect(html).toBe('1 product');
  });

  it('falls back to a product photo when the collection has none', async () => {
    const html = await grid({ blocks: [{ type: 'collection', settings: { collection: 'best-sellers' } }] });
    expect(html).toContain('src="/images/coat.jpg');
  });

  it('skips blocks without a collection', async () => {
    const html = await grid({
      blocks: [{ type: 'collection' }, { type: 'collection', settings: { collection: 'coffee' } }],
    });
    expect(html.match(/class="category-card"/g)).toHaveLength(1);
  });

  it('drops the heading row when the heading and link are empty', async () => {
    const html = await grid({ settings: { heading: '', link_label: '' } });
    expect(html).not.toContain('class="section-heading"');
    expect(html).toContain('<ul class="category-grid__list" role="list">');
  });

  it('hides the link when it has no label', async () => {
    const html = await grid({ settings: { link_label: '' } });
    expect(html).toContain('Shop by category</h2></div>');
    expect(html).not.toContain('class="link"');
  });
});
