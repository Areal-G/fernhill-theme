import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { templateSection } from '../support/sections.ts';

const jacket: Route = {
  name: 'product',
  template: 'product',
  path: '/products/classic-chef-jacket',
  product: 'classic-chef-jacket',
};

describe('product-recommendations', () => {
  it("asks the Recommendations API for this section and this product's complements", async () => {
    const html = await templateSection(jacket, 'related');
    expect(html).toContain(
      'data-url="/recommendations/products?section_id=template--product__related&product_id=101&limit=4&intent=complementary"',
    );
  });

  it('shows the hand-picked collection until the recommendations arrive', async () => {
    const html = await templateSection(jacket, 'related');
    expect(html).toContain('<h2 class="product-recommendations__heading heading">Wear it with</h2>');
    expect(html.match(/<li data-recommendation>/g)).toHaveLength(4);
    const titles = [...html.matchAll(/class="product-card__link card-link">([^<]+)</g)].map((match) => match[1]);
    expect(titles).toEqual(['Waxed bib apron', 'Line cook cap', 'Denim bib apron', 'Kitchen towel, 3 pack']);
  });

  it('never recommends the product on its own page', async () => {
    const html = await templateSection(
      { ...jacket, product: 'line-cook-cap', path: '/products/line-cook-cap' },
      'related',
    );
    expect(html).not.toContain('>Line cook cap<');
    expect(html.match(/<li data-recommendation>/g)).toHaveLength(3);
  });
});
