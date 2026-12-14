import { describe, expect, it } from 'vitest';
import { renderPage, squish } from '../support/theme.ts';

describe('collections list', () => {
  it('links each chosen collection with its photo and product count', async () => {
    const page = squish(
      await renderPage({ name: 'list-collections', template: 'list-collections', path: '/collections' }),
    );
    const html = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
    expect(html).toContain('<h1 class="heading heading--lg">Collections</h1>');
    expect(html.match(/class="list-collections__card"/g)).toHaveLength(4);
    expect(html).toContain(
      '<h2 class="list-collections__title"><a href="/collections/workwear" class="list-collections__link card-link">Workwear</a></h2><p class="list-collections__count text-muted">48 products</p>',
    );
    expect(html).toContain('apron.jpg');
    expect(html).not.toContain('Staff Uniforms</a>');
  });
});
