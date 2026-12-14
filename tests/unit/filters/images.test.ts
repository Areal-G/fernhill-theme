import { describe, expect, it } from 'vitest';
import { FocalPoint, ImageUrl, ShopImage, imageTag, imageUrl } from '../../../tools/preview/filters/images.ts';
import { render } from '../support/engine.ts';

const coat = new ShopImage({
  id: 1,
  file: 'coat.jpg',
  width: 1200,
  height: 1500,
  alt: 'White chef jacket',
  focalPoint: FocalPoint.parse('50% 42%'),
});

describe('FocalPoint', () => {
  it('parses and prints a CSS position', () => {
    const point = FocalPoint.parse('62.5% 50%');
    expect([point.x, point.y]).toEqual([62.5, 50]);
    expect(point.valueOf()).toBe('62.5% 50%');
  });

  it('rejects malformed or out-of-range values', () => {
    expect(() => FocalPoint.parse('center')).toThrow('should look like');
    expect(() => FocalPoint.parse('120% 50%')).toThrow('outside the image');
  });
});

describe('ShopImage', () => {
  it('exposes Shopify image fields', () => {
    expect(coat.src).toBe('/images/coat.jpg');
    expect(coat.aspect_ratio).toBe(0.8);
    expect(coat.presentation.focal_point.valueOf()).toBe('50% 42%');
  });
});

describe('image_url', () => {
  it('scales the height with the width', () => {
    const url = imageUrl(coat, ['width', 600]);
    expect([url.width, url.height]).toEqual([600, 750]);
    expect(url.url).toBe('/images/coat.jpg?width=600&height=750');
  });

  it('never upscales', () => {
    expect(imageUrl(coat, ['width', 3000]).width).toBe(1200);
  });

  it('fits inside a box without a crop', () => {
    const url = imageUrl(coat, ['width', 600], ['height', 600]);
    expect([url.width, url.height]).toEqual([480, 600]);
  });

  it('keeps the box with a crop', () => {
    const url = imageUrl(coat, ['width', 600], ['height', 600], ['crop', 'center']);
    expect([url.width, url.height]).toEqual([600, 600]);
    expect(url.url).toContain('crop=center');
  });

  it('accepts a height alone', () => {
    expect(imageUrl(coat, ['height', 300]).width).toBe(240);
  });

  it('validates its input', () => {
    expect(() => imageUrl('coat.jpg', ['width', 100])).toThrow('expects an image object');
    expect(() => imageUrl(coat)).toThrow('needs a width or a height');
    expect(() => imageUrl(coat, ['width', 0])).toThrow('whole number');
    expect(() => imageUrl(coat, ['width', 10000])).toThrow('whole number');
  });
});

describe('image_tag', () => {
  it('prints src, alt, srcset and intrinsic size', () => {
    const html = imageTag(imageUrl(coat, ['width', 1000]), ['widths', '400, 800, 1600'], ['sizes', '50vw']);
    expect(html).toBe(
      '<img src="/images/coat.jpg?width=1000&amp;height=1250" alt="White chef jacket" ' +
        'srcset="/images/coat.jpg?width=400&amp;height=500 400w, /images/coat.jpg?width=800&amp;height=1000 800w" ' +
        'width="1000" height="1250" sizes="50vw">',
    );
  });

  it('uses Shopify default widths up to the requested width', () => {
    const html = imageTag(imageUrl(coat, ['width', 900]));
    expect(html).toContain('352w');
    expect(html).toContain('832w');
    expect(html).not.toContain('1200w');
  });

  it('passes loading, class, alt overrides and extra attributes through', () => {
    const html = imageTag(
      imageUrl(coat, ['width', 400]),
      ['loading', 'lazy'],
      ['class', 'media__img'],
      ['alt', ''],
      ['fetchpriority', 'low'],
    );
    expect(html).toContain('alt=""');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('class="media__img"');
    expect(html).toContain('fetchpriority="low"');
  });

  it('can drop the srcset', () => {
    expect(imageTag(imageUrl(coat, ['width', 400]), ['srcset', null])).not.toContain('srcset');
  });

  it('only takes image_url output', () => {
    expect(() => imageTag('/images/coat.jpg')).toThrow('expects the output of image_url');
  });

  it('chains in Liquid', async () => {
    const html = await render("{{ image | image_url: width: 400 | image_tag: loading: 'lazy' }}", { image: coat });
    expect(html).toMatch(/^<img src="\/images\/coat\.jpg\?width=400&amp;height=500"/);
  });

  it('prints an image_url as its URL', async () => {
    await expect(render('{{ image | image_url: width: 200 }}', { image: coat })).resolves.toBe(
      '/images/coat.jpg?width=200&height=250',
    );
    expect(imageUrl(coat, ['width', 200])).toBeInstanceOf(ImageUrl);
  });
});
