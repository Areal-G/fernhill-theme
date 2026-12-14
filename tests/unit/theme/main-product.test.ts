import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { jsonScript, templateSection } from '../support/sections.ts';

const jacket: Route = {
  name: 'product',
  template: 'product',
  path: '/products/classic-chef-jacket',
  product: 'classic-chef-jacket',
};

const main = (overrides: Partial<Route> = {}) => templateSection({ ...jacket, ...overrides }, 'main');

describe('main-product', () => {
  it('leads with breadcrumbs through the first collection in the main menu', async () => {
    const html = await main();
    expect(html).toContain(
      '<nav class="breadcrumbs main-product__breadcrumbs" aria-label="Breadcrumbs"><ol class="breadcrumbs__list" role="list"><li class="breadcrumbs__item"><a href="/" class="breadcrumbs__link">Home</a></li><li class="breadcrumbs__item"><a href="/collections/workwear" class="breadcrumbs__link">Workwear</a></li><li class="breadcrumbs__item" aria-current="page">Classic chef jacket</li></ol></nav>',
    );
  });

  it('shows the title, price, rating and description', async () => {
    const html = await main();
    expect(html).toContain('<h1 class="main-product__title heading">Classic chef jacket</h1>');
    expect(html).toContain(
      '<div class="main-product__price" data-product-price><span class="price">$45.00</span></div>',
    );
    expect(html).toContain('<span class="visually-hidden">Rated 4.8 out of 5</span>');
    expect(html).toContain('312 reviews');
    expect(html).toContain('Double-breasted, so you can swap the front');
  });

  it('shows every photo in the track and a labelled thumbnail for each', async () => {
    const html = await main();
    expect(html.match(/data-gallery-slide/g)).toHaveLength(4);
    expect(html).toContain('role="region" aria-label="Product photos, swipe for more" tabindex="0"');
    expect(html).toContain('aria-label="Show photo 2 of 4"');
    expect(html.match(/data-gallery-dot/g)).toHaveLength(4);
    expect(html).toContain('<span class="badge main-product__badge">Best seller</span>');
    // The first photo is the page's main image; the rest load on demand.
    expect(html.match(/loading="eager"/g)).toHaveLength(1);
  });

  it('offers colours as swatches and sizes as buttons, with 3XL sold out', async () => {
    const html = await main();
    expect(html).toContain('Colour: <span class="variant-picker__value" data-selected-value>White</span>');
    expect(html).toContain('Size: <span class="variant-picker__value" data-selected-value>XS</span>');
    expect(html).toMatch(
      /value="White" checked><label [^>]*class="variant-picker__swatch" style="--swatch-color: #f7f5f0">/,
    );
    expect(html.match(/class="variant-picker__button"/g)).toHaveLength(8);
    expect(html).toMatch(/value="3XL" data-sold-out disabled><label [^>]*class="variant-picker__button">3XL/);
    expect(html).toContain('<a href="/pages/size-guide" class="variant-picker__guide">Size guide</a>');
    expect(html).toContain('True to size. Between two? Take the larger one for layering.');
  });

  it('keeps a variant select for shoppers without JavaScript', async () => {
    const html = await main({ variant: 'White / M' });
    expect(html).toContain(
      '<select id="Variant-template--product__main" class="field__input variant-picker__select" name="id" form="ProductForm-template--product__main">',
    );
    expect(html).toMatch(/<option value="101003" selected>White \/ M · \$45.00<\/option>/);
    expect(html).toMatch(/<option value="101007" disabled>White \/ 3XL · \$45.00 · Sold out<\/option>/);
  });

  it('gives the script every variant with its price and button label', async () => {
    const variants = jsonScript(await main(), 'data-variants') as { id: number; available: boolean }[];
    expect(variants).toHaveLength(24);
    expect(variants[2]).toEqual({
      id: 101003,
      options: ['White', 'M'],
      available: true,
      label: 'White · M',
      price_html: '<span class="price">$45.00</span>',
      add_label: 'Add to bag · $45.00',
    });
    expect(variants.filter((variant) => !variant.available)).toHaveLength(3);
  });

  it('posts the form to /cart/add with the quantity and a priced add button', async () => {
    const html = await main({ variant: 'White / M' });
    expect(html).toContain(
      '<form method="post" action="/cart/add" id="ProductForm-template--product__main" accept-charset="UTF-8" enctype="multipart/form-data" novalidate="novalidate">',
    );
    expect(html).not.toContain('<input type="hidden" name="id"');
    expect(html).toContain(
      '<label class="visually-hidden" for="Quantity-template--product__main">Quantity of Classic chef jacket</label>',
    );
    expect(html).toMatch(/name="quantity" value="1" min="1"/);
    expect(html).toContain('<span data-add-label>Add to bag · $45.00</span>');
    expect(html).toContain('data-cart-add-url="/cart/add"');
  });

  it('marks a selected sold-out size and turns the buttons into "Sold out"', async () => {
    const html = await main({ variant: 'White / 3XL' });
    expect(html).toMatch(/value="3XL" checked data-sold-out><label/);
    expect(html).toMatch(/data-add-button data-with-price disabled><span data-add-label>Sold out<\/span>/);
    expect(html).toContain('<span class="main-product__sticky-variant" data-variant-label>White · 3XL</span>');
  });

  it('keeps the colours open when the selected size is sold out everywhere', async () => {
    const html = await main({ variant: 'Black / 3XL' });
    expect(html).toMatch(/value="White">/);
    expect(html).not.toMatch(/value="White" [^>]*disabled/);
  });

  it('lists the perks and the collapsible tabs, with metafields as content', async () => {
    const html = await main();
    expect(html.match(/class="main-product__perk"/g)).toHaveLength(4);
    expect(html).toContain('Embroidery from 10 pieces');
    expect(html).toMatch(
      /<details class="main-product__tab" open><summary class="main-product__tab-summary">Details and fit/,
    );
    expect(html).toContain('<p>100% cotton twill, 240 g/m²');
    expect(html).toContain('<p>Wash at up to 60°C.');
    expect(html).toContain('Shipping and returns');
  });

  it('keeps a sticky add bar for phones tied to the product form', async () => {
    const html = await main({ variant: 'White / M' });
    expect(html).toContain('<span class="main-product__sticky-variant" data-variant-label>White · M</span>');
    expect(html).toContain(
      'form="ProductForm-template--product__main" class="button button--dark main-product__sticky-add" data-add-button><span data-add-label>Add to bag</span>',
    );
  });

  it('leaves room for the Staff Store app block, filled for staff only', async () => {
    expect(await main()).toContain('class="shopify-block shopify-app-block"></div>');
    expect(await main({ customer: 'staff' })).toContain('Paid from your staff allowance');
  });

  it('sends a product without options with a hidden variant id', async () => {
    const html = await main({ product: 'end-grain-board', path: '/products/end-grain-board' });
    expect(html).not.toContain('<variant-picker');
    expect(html).toMatch(/<input type="hidden" name="id" value="\d+">/);
    expect(html).not.toContain('data-variant-label');
  });

  it('hides staff prices and the add button from shoppers without the staff tag', async () => {
    const staffJacket = { product: 'fernhill-staff-jacket', path: '/products/fernhill-staff-jacket' };
    const guest = await main(staffJacket);
    expect(guest).toContain('Staff price');
    expect(guest).toContain('<a href="/account/login" class="button button--dark button--full">Sign in to order</a>');
    expect(guest).not.toContain('<product-form');
    expect(guest).not.toContain('main-product__sticky');

    const staff = await main({ ...staffJacket, customer: 'staff' });
    expect(staff).toContain('<product-form');
    expect(staff).not.toContain('Staff price');
  });
});
