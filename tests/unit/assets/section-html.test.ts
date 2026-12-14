// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { headerSectionId, refreshHeaderBag, replaceFromHtml, sectionIdOf } from '../../../assets/section-html.js';
import { mount } from './support/mount.ts';

const header = (count: number) => `
  <header id="shopify-section-sections--header-group__header" class="shopify-section section-header">
    <a href="/search">Search</a>
    <a href="/cart" class="header__bag" aria-label="Bag, ${count} items"><span>${count}</span></a>
  </header>`;

describe('section-html', () => {
  it("reads a section's id from its wrapper", () => {
    const root = mount(`${header(2)}<div id="shopify-section-template--cart__main"><p>Bag</p></div>`);
    expect(sectionIdOf(root.querySelector('p'))).toBe('template--cart__main');
    expect(sectionIdOf(null)).toBeNull();
    expect(headerSectionId()).toBe('sections--header-group__header');
  });

  it('has no header id on a page without the header', () => {
    mount('<main></main>');
    expect(headerSectionId()).toBeNull();
  });

  it('swaps in the bag link from the new header and returns its name', () => {
    const root = mount(header(2));
    const search = root.querySelector('a[href="/search"]');
    const label = refreshHeaderBag({ 'sections--header-group__header': header(3) }, 'sections--header-group__header');

    expect(label).toBe('Bag, 3 items');
    expect(root.querySelector('.header__bag')?.textContent).toBe('3');
    expect(root.querySelector('a[href="/search"]')).toBe(search);
  });

  it('leaves the page alone when the section is missing', () => {
    const root = mount(header(2));
    expect(refreshHeaderBag({}, 'sections--header-group__header')).toBeNull();
    expect(refreshHeaderBag({ other: header(9) }, null)).toBeNull();
    expect(replaceFromHtml('<p>nothing</p>', '.header__bag')).toBeNull();
    expect(root.querySelector('.header__bag')?.textContent).toBe('2');
  });
});
