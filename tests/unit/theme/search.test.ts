import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { renderPage, squish } from '../support/theme.ts';

async function main(route: Route) {
  const html = squish(await renderPage(route));
  return html.slice(html.indexOf('<main'), html.indexOf('</main>'));
}

const search = (terms: string): Route => ({
  name: 'search',
  template: 'search',
  path: '/search',
  query: { q: terms, type: 'product' },
  search: terms,
});

describe('search page', () => {
  it('keeps the terms in a labelled search form', async () => {
    const html = await main(search('apron'));
    expect(html).toContain('<form action="/search" method="get" role="search" class="main-search__form">');
    expect(html).toContain(
      '<label class="visually-hidden" for="SearchTerms-template--search__main">Search the shop</label>',
    );
    expect(html).toContain('name="q" value="apron"');
    expect(html).toContain('<input type="hidden" name="type" value="product">');
  });

  it('counts the results and shows them as product cards', async () => {
    const html = await main(search('apron'));
    expect(html).toContain('<p class="main-search__count text-muted" role="status">3 results for “apron”</p>');
    expect(html.match(/class="product-card"/g)).toHaveLength(3);
    expect(html).toContain('>Waxed bib apron</a>');
    expect(html).not.toContain('class="pagination"');
  });

  it('uses the singular for one result', async () => {
    const html = await main(search('gyuto'));
    expect(html).toContain('1 result for “gyuto”');
  });

  it('explains an empty search and escapes the terms', async () => {
    const html = await main(search('<b>tablecloth</b>'));
    expect(html).toContain('<h2 class="heading heading--sm">No results for “&lt;b&gt;tablecloth&lt;/b&gt;”</h2>');
    expect(html).toContain('Check the spelling, or try a broader word like apron or knife.');
    expect(html).not.toContain('class="product-card"');
    expect(html).toContain('name="q" value="&lt;b&gt;tablecloth&lt;/b&gt;"');
  });

  it('asks for terms before a search is made', async () => {
    const html = await main({ name: 'search', template: 'search', path: '/search', search: '' });
    expect(html).toContain("Type what you're looking for, like apron or knife.");
    expect(html).not.toContain('role="status"');
  });
});
