import { describe, expect, it } from 'vitest';
import { resolveSettings, storefrontUrl, type Resources } from '../../../tools/preview/settings.ts';
import { readSchema, parseThemeJson } from '../../../tools/preview/schema.ts';
import { ShopFont } from '../../../tools/preview/filters/fonts.ts';

const resources: Resources = {
  image: (file) => ({ image: file }),
  collection: (handle) => ({ collection: handle }),
  product: (handle) => ({ product: handle }),
  blog: (handle) => ({ blog: handle }),
  article: (handle) => ({ article: handle }),
  page: (handle) => ({ page: handle }),
  linklist: (handle) => ({ menu: handle }),
};

const resolve = (definitions: Parameters<typeof resolveSettings>[0], values: Record<string, unknown>) =>
  resolveSettings(definitions, values, resources, 'sections/test.liquid');

describe('resolveSettings', () => {
  it('falls back to defaults and empty values', () => {
    expect(
      resolve(
        [
          { type: 'text', id: 'heading', default: 'Hello' },
          { type: 'checkbox', id: 'show' },
          { type: 'collection', id: 'collection' },
          { type: 'product_list', id: 'products' },
          { type: 'url', id: 'link' },
          { type: 'header', content: 'Layout' },
        ],
        {},
      ),
    ).toEqual({ heading: 'Hello', show: false, collection: null, products: [], link: '' });
  });

  it('turns resource settings into objects', () => {
    expect(
      resolve(
        [
          { type: 'image_picker', id: 'image' },
          { type: 'collection_list', id: 'collections' },
          { type: 'link_list', id: 'menu' },
          { type: 'article', id: 'article' },
        ],
        {
          image: 'shopify://shop_images/hero.jpg',
          collections: ['workwear', 'kitchen'],
          menu: 'main-menu',
          article: 'journal/knife',
        },
      ),
    ).toEqual({
      image: { image: 'hero.jpg' },
      collections: [{ collection: 'workwear' }, { collection: 'kitchen' }],
      menu: { menu: 'main-menu' },
      article: { article: 'journal/knife' },
    });
  });

  it('reads fonts and storefront URLs', () => {
    const settings = resolve(
      [
        { type: 'font_picker', id: 'font', default: 'inter_n4' },
        { type: 'url', id: 'link' },
      ],
      { link: 'shopify://collections/workwear' },
    );
    expect(settings.font).toBeInstanceOf(ShopFont);
    expect(settings.link).toBe('/collections/workwear');
    expect(storefrontUrl('https://example.com')).toBe('https://example.com');
  });

  it('validates values against the schema', () => {
    expect(() => resolve([{ type: 'text', id: 'heading' }], { title: 'x' })).toThrow(
      'sections/test.liquid: "title" is not a setting in the schema',
    );
    expect(() => resolve([{ type: 'select', id: 'size', options: [{ value: 'small' }] }], { size: 'huge' })).toThrow(
      'setting "size" has no option "huge"',
    );
    expect(() => resolve([{ type: 'range', id: 'columns' }], { columns: '3' })).toThrow('should be a number');
    expect(() => resolve([{ type: 'checkbox', id: 'show' }], { show: 'yes' })).toThrow('should be true or false');
    expect(() => resolve([{ type: 'image_picker', id: 'image' }], { image: 'hero.jpg' })).toThrow(
      'shopify://shop_images/hero.jpg',
    );
    expect(() => resolve([{ type: 'metaobject', id: 'thing' }], { thing: 'x' })).toThrow(
      'type the preview does not know: "metaobject"',
    );
    expect(() => resolve([{ type: 'text' }], {})).toThrow('a "text" setting has no id');
  });
});

describe('readSchema', () => {
  it('reads the schema JSON from a section file', () => {
    const schema = readSchema(
      '<p></p>{%- schema -%}{"name": "Hero", "tag": "section"}{%- endschema -%}',
      'hero.liquid',
    );
    expect(schema).toMatchObject({ name: 'Hero', tag: 'section', settings: [], blocks: [] });
  });

  it('reports missing, repeated and broken schemas', () => {
    expect(() => readSchema('<p></p>', 'a.liquid')).toThrow('a.liquid has no {% schema %}');
    expect(() => readSchema('{% schema %}{}{% endschema %}{% schema %}{}{% endschema %}', 'b.liquid')).toThrow(
      'more than one',
    );
    expect(() => readSchema('{% schema %}{name}{% endschema %}', 'c.liquid')).toThrow('not valid JSON');
    expect(() => readSchema('{% schema %}{"tag": "span"}{% endschema %}', 'd.liquid')).toThrow(
      'c.liquid'.replace('c', 'd'),
    );
  });
});

describe('parseThemeJson', () => {
  it('ignores the comment Shopify writes at the top', () => {
    expect(parseThemeJson('/*\n * Generated\n */\n{"a": 1}', 'x.json')).toEqual({ a: 1 });
    expect(() => parseThemeJson('{', 'x.json')).toThrow('x.json is not valid JSON');
  });
});
