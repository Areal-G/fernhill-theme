import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findPage, pageFile, safeJoin } from '../../../tools/preview/serve.ts';

const MAIN = 'template--collection__main';
const entry = (name: string, path: string, query: string, file: string) => ({
  name,
  path,
  query,
  file,
  sections: { [MAIN]: `sections/${name}/${MAIN}.html` },
});

const manifest = [
  entry('collection', '/collections/workwear', '', 'collection.html'),
  entry('collection-page-2', '/collections/workwear', 'page=2', 'collection-page-2.html'),
  entry('collection-staff', '/collections/staff-uniforms', '', 'collection-staff.html'),
  entry('collection-staff-signed-in', '/collections/staff-uniforms', '', 'signed-in.html'),
];

const url = (value: string) => new URL(value, 'http://preview.local');
const at = (value: string) => findPage(manifest, url(value))?.file;

describe('findPage', () => {
  it('matches the path and query exactly first', () => {
    expect(at('/collections/workwear?page=2')).toBe('collection-page-2.html');
  });

  it('falls back to the path alone', () => {
    expect(at('/collections/workwear?sort_by=price-ascending')).toBe('collection.html');
  });

  it('takes the first route listed for a shared path', () => {
    expect(at('/collections/staff-uniforms')).toBe('collection-staff.html');
  });

  it('opens any route by name under /_/', () => {
    expect(at('/_/collection-staff-signed-in')).toBe('signed-in.html');
    expect(at('/_/nope')).toBeUndefined();
  });

  it('finds nothing for unknown paths', () => {
    expect(at('/products/unknown')).toBeUndefined();
  });
});

describe('pageFile', () => {
  const send = (value: string) => {
    const found = findPage(manifest, url(value));
    return found && pageFile(found, url(value));
  };

  it('sends the whole page without section_id', () => {
    expect(send('/collections/workwear?page=2')).toBe('collection-page-2.html');
  });

  it('sends only the section asked for, from the page the rest of the query picks', () => {
    expect(send(`/collections/workwear?page=2&section_id=${MAIN}`)).toBe(`sections/collection-page-2/${MAIN}.html`);
    expect(send(`/collections/workwear?section_id=${MAIN}&page=2`)).toBe(`sections/collection-page-2/${MAIN}.html`);
    expect(send(`/_/collection-staff?section_id=${MAIN}`)).toBe(`sections/collection-staff/${MAIN}.html`);
  });

  it('finds nothing for a section the page does not have', () => {
    expect(send('/collections/workwear?section_id=template--product__main')).toBeUndefined();
  });
});

describe('safeJoin', () => {
  const folder = path.resolve('assets');

  it('resolves files inside the folder', () => {
    expect(safeJoin(folder, 'base.css')).toBe(path.join(folder, 'base.css'));
  });

  it('refuses paths that climb out', () => {
    expect(safeJoin(folder, '../.env')).toBeUndefined();
    expect(safeJoin(folder, '%2e%2e/package.json')).toBeUndefined();
  });
});
