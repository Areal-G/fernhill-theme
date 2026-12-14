import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionInput } from '../support/sections.ts';
import { squish } from '../support/theme.ts';

const featured = async (input: SectionInput) => squish(await renderSection('featured-collection', input));
const tab = (collection: string, label = '') => ({ type: 'collection', settings: { collection, label } });

const PREFIX = 'template--index__best_sellers';

describe('featured collection on the home page', () => {
  it('loads its script without blocking the page', async () => {
    expect(await homeSection('best_sellers')).toContain(
      '<script src="/assets/collection-tabs.js" type="module" defer></script>',
    );
  });

  it('names the tab list after the heading', async () => {
    const html = await homeSection('best_sellers');
    expect(html).toContain(
      `<h2 id="FeaturedCollection-${PREFIX}" class="heading heading--md">Best sellers this month</h2>`,
    );
    expect(html).toContain(
      `<div class="featured-collection__tabs" role="tablist" aria-labelledby="FeaturedCollection-${PREFIX}">`,
    );
  });

  it('renders one tab per collection, with only the first selected and focusable', async () => {
    const html = await homeSection('best_sellers');
    const tabs = [...html.matchAll(/<button type="button" role="tab"[^>]*>([^<]+)<\/button>/g)];
    expect(tabs.map((match) => match[1])).toEqual(['All', 'Workwear', 'Kitchen', 'Coffee']);
    expect(tabs[0]?.[0]).toContain(
      `id="${PREFIX}-tab-all" class="pill featured-collection__tab" aria-selected="true" aria-controls="${PREFIX}-panel-all" tabindex="0"`,
    );
    for (const other of tabs.slice(1)) {
      expect(other[0]).toContain('aria-selected="false"');
      expect(other[0]).toContain('tabindex="-1"');
    }
  });

  it('shows the first panel and hides the others until a tab is chosen', async () => {
    const html = await homeSection('best_sellers');
    expect(html).toContain(
      `<div id="${PREFIX}-panel-all" class="featured-collection__panel" role="tabpanel" aria-labelledby="${PREFIX}-tab-all">`,
    );
    for (const key of ['workwear', 'kitchen', 'coffee']) {
      expect(html).toContain(
        `<div id="${PREFIX}-panel-${key}" class="featured-collection__panel" role="tabpanel" aria-labelledby="${PREFIX}-tab-${key}" hidden>`,
      );
    }
  });

  it('fills each panel with that collection’s products', async () => {
    const html = await homeSection('best_sellers');
    const panels = html.split('class="featured-collection__panel"').slice(1);
    const titles = panels.map((panel) =>
      [...panel.matchAll(/class="product-card__link card-link">([^<]+)</g)].map((match) => match[1]),
    );
    expect(titles[0]).toEqual(['Classic chef jacket', 'Waxed bib apron', 'Cast iron pan 26 cm', 'Gyuto knife 21 cm']);
    expect(titles[1]).toHaveLength(4);
    expect(titles[3]).toEqual([
      'House espresso beans',
      'Pour-over filters, 100 pack',
      'House espresso beans',
      'Pour-over filters, 100 pack',
    ]);
  });
});

describe('featured collection settings', () => {
  it('shows a plain grid without tabs for a single collection', async () => {
    const html = await featured({ blocks: [tab('kitchen')] });
    expect(html).not.toContain('role="tab');
    expect(html).toContain('<div id="test-featured-collection-panel-block-1" class="featured-collection__panel">');
    expect(html).not.toContain(' hidden');
  });

  it('limits the products per collection', async () => {
    const html = await featured({ settings: { products_to_show: 2 }, blocks: [tab('kitchen')] });
    expect(html.match(/class="product-card"/g)).toHaveLength(2);
  });

  it('labels a tab with the collection title when the label is empty', async () => {
    const html = await featured({ blocks: [tab('kitchen'), tab('tools', 'Knives & boards')] });
    expect(html).toContain('tabindex="0">Kitchen</button>');
    expect(html).toContain('tabindex="-1">Knives &amp; boards</button>');
  });

  it('skips blocks without a collection, so the first real one is selected', async () => {
    const html = await featured({ blocks: [{ type: 'collection' }, tab('kitchen'), tab('coffee')] });
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toContain(
      'id="test-featured-collection-tab-block-2" class="pill featured-collection__tab" aria-selected="true"',
    );
    expect(html).not.toContain('panel-block-1');
  });

  it('renders the heading alone when no collection is chosen', async () => {
    const html = await featured({});
    expect(html).toContain('Best sellers this month</h2></div></collection-tabs>');
  });
});
