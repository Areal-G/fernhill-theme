import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURES_DIR, loadFixtures } from '../../../tools/preview/fixtures/load.ts';
import { jpegSize } from '../../../tools/preview/fixtures/jpeg-size.ts';

const copies: string[] = [];

function copyFixtures(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fernhill-fixtures-'));
  cpSync(FIXTURES_DIR, dir, { recursive: true });
  copies.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of copies.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the fixtures folder', () => {
  const fixtures = loadFixtures();

  it('loads and validates', () => {
    expect(fixtures.shop.name).toBe('Fernhill Supply Co.');
    expect(fixtures.products.size).toBeGreaterThanOrEqual(14);
  });

  it('has data for every page the theme renders', () => {
    expect([...fixtures.collections.keys()]).toEqual(
      expect.arrayContaining(['workwear', 'staff-uniforms', 'kitchen', 'coffee', 'tools', 'best-sellers']),
    );
    expect([...fixtures.carts.keys()]).toEqual(expect.arrayContaining(['default', 'empty', 'staff-bag']));
    expect([...fixtures.customers.keys()].sort()).toEqual(['regular', 'staff']);
    expect(fixtures.blogs.get('journal')?.articles).toHaveLength(3);
    expect(Object.keys(fixtures.menus)).toEqual(
      expect.arrayContaining(['main-menu', 'footer-shop', 'footer-teams', 'footer-help', 'footer-legal']),
    );
  });

  it('reads the size of every photo', () => {
    expect(fixtures.imageSizes.size).toBe(18);
    for (const size of fixtures.imageSizes.values()) expect(size.width).toBeGreaterThan(0);
  });

  it('credits every photo', () => {
    const credits = readFileSync(path.join(FIXTURES_DIR, 'images', 'CREDITS.txt'), 'utf8');
    const photos = readdirSync(path.join(FIXTURES_DIR, 'images')).filter((file) => file.endsWith('.jpg'));
    expect(photos.filter((photo) => !credits.includes(photo))).toEqual([]);
  });
});

describe('fixture validation', () => {
  it('names the file and the field of a bad fixture', () => {
    const dir = copyFixtures();
    const file = path.join(dir, 'products', 'wool-scarf.json');
    const product = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...product, price: '30.00' }));
    expect(() => loadFixtures(dir)).toThrow('fixtures/products/wool-scarf.json: price:');
  });

  it('requires file names to match handles', () => {
    const dir = copyFixtures();
    cpSync(path.join(dir, 'products', 'wool-scarf.json'), path.join(dir, 'products', 'scarf.json'));
    expect(() => loadFixtures(dir)).toThrow('handle "wool-scarf" should match the file name "scarf"');
  });

  it('rejects references to missing products and images', () => {
    const dir = copyFixtures();
    const file = path.join(dir, 'carts', 'empty.json');
    writeFileSync(file, JSON.stringify({ items: [{ product: 'ghost', quantity: 1 }] }));
    expect(() => loadFixtures(dir)).toThrow('fixtures/carts/empty.json: no product "ghost"');

    writeFileSync(file, JSON.stringify({ items: [] }));
    rmSync(path.join(dir, 'images', 'towel.jpg'));
    expect(() => loadFixtures(dir)).toThrow('image towel.jpg is not in fixtures/images');
  });

  it('rejects unknown fields', () => {
    const dir = copyFixtures();
    writeFileSync(path.join(dir, 'carts', 'empty.json'), JSON.stringify({ items: [], lines: [] }));
    expect(() => loadFixtures(dir)).toThrow('fixtures/carts/empty.json');
  });
});

describe('jpegSize', () => {
  const jpeg = (...segments: number[][]) => new Uint8Array([0xff, 0xd8, ...segments.flat()]);

  it('reads the frame header after other segments', () => {
    const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
    const sof0 = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xf4, 0x03, 0x20, 0x03];
    expect(jpegSize(jpeg(app0, sof0))).toEqual({ width: 800, height: 500 });
  });

  it('rejects files that are not JPEGs or have no frame', () => {
    expect(() => jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'logo.png')).toThrow('logo.png is not a JPEG');
    expect(() => jpegSize(jpeg([0xff, 0xd9, 0x00, 0x02]))).toThrow('no JPEG frame header');
    expect(() => jpegSize(jpeg([0x00, 0x00, 0x00, 0x00]))).toThrow('broken JPEG marker');
  });
});
