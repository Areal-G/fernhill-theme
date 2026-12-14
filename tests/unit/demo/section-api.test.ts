import { describe, expect, it } from 'vitest';
import { findPage, pageFile } from '../../../tools/demo/browser/section-api.js';
import * as previewServer from '../../../tools/preview/serve.ts';

const MAIN = 'template--collection__main';
const entry = (name: string, path: string, query: string, view: string) => ({
  name,
  path,
  query,
  view,
  file: `${name}.html`,
  sections: { [MAIN]: `sections/${name}/${MAIN}.html` },
});

const pages = [
  entry('collection', '/collections/workwear', '', 'shopper'),
  entry('collection-page-2', '/collections/workwear', 'page=2', 'shopper'),
  entry('collection-as-staff', '/collections/workwear', '', 'staff'),
  entry('collection-staff', '/collections/staff-uniforms', '', 'shopper'),
  entry('collection-staff-signed-in', '/collections/staff-uniforms', '', 'staff'),
  entry('cart', '/cart', '', 'staff'),
];

const urls = [
  '/collections/workwear',
  '/collections/workwear?page=2',
  `/collections/workwear?section_id=${MAIN}&page=2`,
  `/collections/workwear?page=2&section_id=${MAIN}`,
  '/collections/workwear?sort_by=price-ascending',
  '/collections/staff-uniforms',
  `/collections/staff-uniforms?section_id=${MAIN}`,
  `/_/collection-staff-signed-in?section_id=${MAIN}`,
  '/collections/workwear?section_id=nope',
  '/_/nope',
  '/products/unknown',
  '/cart',
];
const url = (value: string) => new URL(value, 'http://demo.local');

describe('the demo Section Rendering API', () => {
  it('picks the same page and file as the preview server when the view does not matter', () => {
    for (const value of urls) {
      const demo = findPage(pages, url(value));
      const preview = previewServer.findPage(pages, url(value));
      expect(demo?.name, value).toBe(preview?.name);
      expect(demo && pageFile(demo, url(value)), value).toBe(preview && previewServer.pageFile(preview, url(value)));
    }
  });

  it('prefers the page for the visitor’s view', () => {
    expect(findPage(pages, url('/collections/staff-uniforms'), 'staff')?.name).toBe('collection-staff-signed-in');
    expect(findPage(pages, url('/collections/staff-uniforms'), 'shopper')?.name).toBe('collection-staff');
    expect(findPage(pages, url('/collections/workwear'), 'staff')?.name).toBe('collection-as-staff');
  });

  it('still matches the query exactly before the view', () => {
    expect(findPage(pages, url('/collections/workwear?page=2'), 'staff')?.name).toBe('collection-page-2');
  });

  it('falls back to the other view when the visitor’s has no page', () => {
    expect(findPage(pages, url('/cart'), 'shopper')?.name).toBe('cart');
  });

  it('sends only the section asked for, or nothing when the page has no such section', () => {
    const page = findPage(pages, url('/collections/workwear'), 'staff');
    if (!page) throw new Error('No page');
    expect(pageFile(page, url(`/collections/workwear?section_id=${MAIN}`))).toBe(
      `sections/collection-as-staff/${MAIN}.html`,
    );
    expect(pageFile(page, url('/collections/workwear?section_id=nope'))).toBeUndefined();
    expect(pageFile(page, url('/collections/workwear'))).toBe('collection-as-staff.html');
  });
});
