import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findPage, safeJoin } from '../../../tools/preview/serve.ts';

const manifest = [
  { name: 'collection', path: '/collections/workwear', query: '', file: 'collection.html' },
  { name: 'collection-page-2', path: '/collections/workwear', query: 'page=2', file: 'collection-page-2.html' },
  { name: 'collection-staff', path: '/collections/staff-uniforms', query: '', file: 'collection-staff.html' },
  { name: 'collection-staff-signed-in', path: '/collections/staff-uniforms', query: '', file: 'signed-in.html' },
];

const at = (url: string) => findPage(manifest, new URL(url, 'http://preview.local'));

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
