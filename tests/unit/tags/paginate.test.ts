import { describe, expect, it } from 'vitest';
import { pageNumbers, paginate } from '../../../tools/preview/tags/paginate.ts';
import { render, testEngine } from '../support/engine.ts';

const request = (query = '') => ({ path: '/collections/workwear', query: new URLSearchParams(query) });

describe('pageNumbers', () => {
  it('shows the first pages, a gap and the last page', () => {
    expect(pageNumbers(1, 8, 3)).toEqual([1, 2, 3, null, 8]);
  });

  it('shows the pages around the current one', () => {
    expect(pageNumbers(5, 9, 2)).toEqual([1, null, 4, 5, 6, null, 9]);
  });

  it('shows a single hidden page instead of a gap', () => {
    expect(pageNumbers(4, 6, 2)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('paginate', () => {
  it('describes the first page', () => {
    const state = paginate(48, 6, request());
    expect(state).toMatchObject({ current_page: 1, current_offset: 0, items: 48, pages: 8, previous: null });
    expect(state.next).toEqual({ title: 'Next »', url: '/collections/workwear?page=2', is_link: true });
    expect(state.parts.map((part) => part.title)).toEqual(['1', '2', '3', '…', '8']);
    expect(state.parts[0]?.is_link).toBe(false);
  });

  it('keeps other query parameters in page links', () => {
    const state = paginate(48, 6, request('sort_by=price-ascending&page=3'));
    expect(state.current_page).toBe(3);
    expect(state.previous?.url).toBe('/collections/workwear?sort_by=price-ascending&page=2');
  });

  it('clamps pages past the end and ignores junk', () => {
    expect(paginate(10, 6, request('page=9')).current_page).toBe(2);
    expect(paginate(10, 6, request('page=abc')).current_page).toBe(1);
  });

  it('has one page when empty', () => {
    expect(paginate(0, 6, request())).toMatchObject({ pages: 1, next: null, parts: [{ title: '1' }] });
  });

  it('rejects page sizes Shopify rejects', () => {
    expect(() => paginate(10, 0, request())).toThrow('page size');
    expect(() => paginate(10, 251, request())).toThrow('page size');
  });
});

describe('{% paginate %}', () => {
  const collection = { title: 'Workwear', products: ['a', 'b', 'c', 'd', 'e'] };

  it('slices the array inside the tag only', async () => {
    const engine = testEngine({ request: request('page=2') });
    const template =
      '{% paginate collection.products by 2 %}{{ collection.title }}:{{ collection.products | join: "," }} {{ paginate.current_page }}/{{ paginate.pages }}{% endpaginate %} {{ collection.products.size }}';
    await expect(render(template, { collection }, engine)).resolves.toBe('Workwear:c,d 2/3 5');
  });

  it('reads the page size from a variable', async () => {
    await expect(
      render('{% paginate collection.products by size %}{{ collection.products.size }}{% endpaginate %}', {
        collection,
        size: 4,
      }),
    ).resolves.toBe('4');
  });

  it('rejects things that are not arrays', async () => {
    await expect(render('{% paginate collection.title by 2 %}{% endpaginate %}', { collection })).rejects.toThrow(
      'is not an array',
    );
    await expect(render('{% paginate collection.products %}{% endpaginate %}', { collection })).rejects.toThrow(
      'expected "array by size"',
    );
  });
});
