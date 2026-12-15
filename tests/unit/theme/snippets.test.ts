import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../../tools/preview/theme.ts';
import { renderInTheme, squish } from '../support/theme.ts';

const card = async (handle: string, customer: string | null = null, extra = '') =>
  squish(await renderInTheme(`{% render 'product-card', product: all_products['${handle}']${extra} %}`, { customer }));

describe('breadcrumbs', () => {
  it('links home and marks the current page', async () => {
    const html = squish(await renderInTheme("{% render 'breadcrumbs', title: 'Workwear' %}"));
    expect(html).toBe(
      '<nav class="breadcrumbs" aria-label="Breadcrumbs"><ol class="breadcrumbs__list" role="list"><li class="breadcrumbs__item"><a href="/" class="breadcrumbs__link">Home</a></li><li class="breadcrumbs__item" aria-current="page">Workwear</li></ol></nav>',
    );
  });

  it('puts a parent collection between home and the page, and takes extra classes', async () => {
    const html = squish(
      await renderInTheme(
        "{% render 'breadcrumbs', title: 'Gyuto knife', parent: collections['kitchen'], class: 'main-product__breadcrumbs' %}",
      ),
    );
    expect(html).toContain('<nav class="breadcrumbs main-product__breadcrumbs"');
    expect(html).toContain(
      '<li class="breadcrumbs__item"><a href="/collections/kitchen" class="breadcrumbs__link">Kitchen</a></li><li class="breadcrumbs__item" aria-current="page">Gyuto knife</li>',
    );
  });

  it('is the one trail the collection, staff collection and product pages use', () => {
    for (const file of ['main-collection', 'main-collection-staff', 'main-product']) {
      const liquid = readFileSync(path.join(REPO_ROOT, `sections/${file}.liquid`), 'utf8');
      expect(liquid, file).toContain("render 'breadcrumbs'");
      expect(liquid, file).toContain("'component-breadcrumbs.css' | asset_url | stylesheet_tag");
    }
  });
});

describe('icon', () => {
  it('renders a decorative svg at the given size', async () => {
    const html = squish(await renderInTheme("{% render 'icon', name: 'bag', size: 18, class: 'header__icon' %}"));
    expect(html).toContain('class="icon icon--bag header__icon" width="18" height="18"');
    expect(html).toContain('aria-hidden="true" focusable="false"');
    expect(html).toContain('<path d="M4 9h16l-1.5 11h-13z"/>');
  });

  it('defaults to 20 pixels and fills the star', async () => {
    const html = squish(await renderInTheme("{% render 'icon', name: 'star' %}"));
    expect(html).toContain('width="20" height="20" viewBox="0 0 24 24" fill="currentColor"');
  });

  it('draws a shape for every icon name it documents', async () => {
    const source = readFileSync(path.join(REPO_ROOT, 'snippets/icon.liquid'), 'utf8');
    const documented = /@param \{string\} name - (.+)/.exec(source)?.[1] ?? '';
    const names = documented.split(/, | or /);
    expect(names).toEqual(expect.arrayContaining(['chevron-down', 'chevron-left', 'chevron-right', 'tiktok']));
    for (const name of names) {
      const html = await renderInTheme(`{% render 'icon', name: '${name}' %}`);
      expect(html, name).toMatch(/<(path|circle|rect) /);
    }
  });
});

describe('button', () => {
  it('renders a link when given a url', async () => {
    const html = squish(
      await renderInTheme("{% render 'button', label: 'Shop workwear', url: '/collections/workwear' %}"),
    );
    expect(html).toBe('<a href="/collections/workwear" class="button button--dark">Shop workwear</a>');
  });

  it('renders a button with style, type, width and classes', async () => {
    const html = squish(
      await renderInTheme(
        "{% render 'button', label: 'Join', style: 'cream', type: 'submit', full_width: true, class: 'footer__join' %}",
      ),
    );
    expect(html).toBe('<button type="submit" class="button button--cream button--full footer__join">Join</button>');
  });
});

describe('image', () => {
  const coat = "all_products['classic-chef-jacket'].featured_image";

  it('is lazy by default with its alt text and focal point', async () => {
    const html = await renderInTheme(`{% render 'image', image: ${coat} %}`);
    expect(html).toContain('alt="White double-breasted chef jacket on a cook"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('fetchpriority="auto"');
    expect(html).toContain('style="--focal-point: 50% 42%"');
    expect(html).toContain('sizes="100vw"');
  });

  it('loads eagerly with high priority above the fold', async () => {
    const html = await renderInTheme(`{% render 'image', image: ${coat}, loading: 'eager' %}`);
    expect(html).toContain('loading="eager"');
    expect(html).toContain('fetchpriority="high"');
  });

  it('takes alt, widths and sizes', async () => {
    const html = await renderInTheme(
      `{% render 'image', image: ${coat}, alt: '', widths: '400, 800', sizes: '50vw' %}`,
    );
    expect(html).toContain('alt=""');
    expect(html).toContain('400w, /images/coat.jpg?width=800&amp;height=1200 800w"');
    expect(html).toContain('sizes="50vw"');
  });

  it('renders nothing without an image', async () => {
    expect(
      (
        await renderInTheme("{% render 'image', image: all_products['gyuto-knife-21-cm'].metafields.custom.missing %}")
      ).trim(),
    ).toBe('');
  });
});

describe('price', () => {
  const price = async (args: string) => squish(await renderInTheme(`{% render 'price', ${args} %}`));

  it('shows the full price by default and the short one on cards', async () => {
    expect(await price("product: all_products['classic-chef-jacket']")).toBe('<span class="price">$45.00</span>');
    expect(await price("product: all_products['classic-chef-jacket'], format: 'card'")).toBe(
      '<span class="price">$45</span>',
    );
  });

  it('shows sale and compare-at prices with labels for screen readers', async () => {
    expect(await price("product: all_products['denim-bib-apron'], format: 'card'")).toBe(
      '<span class="price price--sale"><span class="visually-hidden">Sale price</span>' +
        '<span class="price__sale">$34</span><span class="visually-hidden">Regular price</span>' +
        '<s class="price__compare">$42</s></span>',
    );
  });

  it('uses the variant price when given a variant', async () => {
    expect(await price("variant: all_products['denim-bib-apron'].variants.first")).toContain('$34.00');
  });

  it('shows Staff price when locked', async () => {
    expect(await price("product: all_products['fernhill-staff-jacket'], locked: true")).toBe(
      '<span class="price">Staff price</span>',
    );
  });
});

describe('staff-customer', () => {
  const source = readFileSync(path.join(REPO_ROOT, 'snippets/staff-customer.liquid'), 'utf8');
  const check = async (customer: string | null, staffTag = 'staff-store') =>
    (await renderInTheme(source, { customer }, { settings: { staff_tag: staffTag } })).trim();

  it('says true only for a signed-in customer with the staff tag', async () => {
    expect(await check('staff')).toBe('true');
    expect(await check('regular')).toBe('');
    expect(await check(null)).toBe('');
  });

  it('follows the Staff customer tag setting, and a blank tag lets nobody in', async () => {
    expect(await check('staff', 'kitchen-crew')).toBe('');
    expect(await check('staff', '')).toBe('');
  });

  it('is what the product card, product page and staff collection ask', () => {
    for (const file of [
      'snippets/product-card.liquid',
      'sections/main-product.liquid',
      'sections/main-collection-staff.liquid',
    ]) {
      const liquid = readFileSync(path.join(REPO_ROOT, file), 'utf8');
      expect(liquid, file).toContain("render 'staff-customer'");
      expect(liquid, file).not.toContain('settings.staff_tag');
    }
  });
});

describe('product-card', () => {
  it('matches the S1 jacket card: plain badge, short price, subtitle and swatches', async () => {
    const html = await card('classic-chef-jacket');
    expect(html).toContain('<span class="badge badge--plain product-card__badge">Best seller</span>');
    expect(html).toContain(
      '<h3 class="product-card__title"><a href="/products/classic-chef-jacket" class="product-card__link card-link">Classic chef jacket</a></h3>',
    );
    expect(html).toContain('<span class="price">$45</span>');
    expect(html).toContain('<span class="product-card__subtitle">Cotton twill · XS to 4XL</span>');
    expect(html).toContain('<span class="visually-hidden">Colours: White, Black, Sage</span>');
    expect(html.match(/class="swatch( swatch--selected)?"/g)).toEqual([
      'class="swatch swatch--selected"',
      'class="swatch"',
      'class="swatch"',
    ]);
    expect(html).toContain('style="--swatch-color: #f7f5f0"');
  });

  it('shows a Sale badge with both prices', async () => {
    const html = await card('denim-bib-apron');
    expect(html).toContain('badge--sale product-card__badge">Sale</span>');
    expect(html).toContain('<span class="price__sale">$34</span>');
  });

  it('shows a New badge for products tagged new', async () => {
    expect(await card('line-cook-cap')).toContain('badge--new product-card__badge">New</span>');
  });

  it('has no badge or swatches when there is nothing to show', async () => {
    const html = await card('gyuto-knife-21-cm');
    expect(html).not.toContain('badge');
    expect(html).not.toContain('swatches');
    expect(html).toContain('Carbon steel · oak handle');
  });

  it('locks staff-only products for shoppers without the staff tag', async () => {
    for (const customer of [null, 'regular']) {
      const html = await card('fernhill-staff-jacket', customer);
      expect(html).toContain('badge--staff product-card__badge"><svg class="icon icon--lock"');
      expect(html).toContain('Staff only</span>');
      expect(html).toContain('<span class="price">Staff price</span>');
      expect(html).toContain('<span class="product-card__subtitle">Sign in to order</span>');
    }
  });

  it('shows staff the price and the subtitle', async () => {
    const html = await card('fernhill-staff-jacket', 'staff');
    expect(html).toContain('Staff only</span>');
    expect(html).toContain('<span class="price">$52</span>');
    expect(html).toContain('Olive twill · embroidered');
  });

  it('sizes its photo for a grid four across, two below 990px', async () => {
    expect(await card('wool-scarf')).toContain('sizes="(min-width: 990px) 25vw, 50vw"');
  });

  it('titles the card with an h3 and takes image sizes and eager loading', async () => {
    const html = await card('wool-scarf', null, ", sizes: '50vw', loading: 'eager'");
    expect(html).toContain('<h3 class="product-card__title">');
    expect(html).toContain('sizes="50vw"');
    expect(html).toContain('loading="eager"');
  });
});
