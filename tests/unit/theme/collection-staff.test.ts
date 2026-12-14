import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { fixtures, renderPage, squish } from '../support/theme.ts';

const staffUniforms: Route = {
  name: 'collection-staff',
  template: 'collection.staff',
  path: '/collections/staff-uniforms',
  collection: 'staff-uniforms',
};

async function page(customer: string | null) {
  return squish(await renderPage({ ...staffUniforms, customer }));
}

function main(html: string) {
  return html.slice(html.indexOf('<main'), html.indexOf('</main>'));
}

const staffProducts = (fixtures.collections.get('staff-uniforms')?.products ?? []).map((handle) => {
  const product = fixtures.products.get(handle);
  if (!product) throw new Error(`Missing product fixture ${handle}`);
  return product;
});

describe.each([
  ['signed out', null],
  ['signed in without the staff tag', 'regular'],
])('staff collection, %s', (_label, customer) => {
  it('shows the sign-in card with a work email form that posts to the customer login', async () => {
    const html = main(await page(customer));
    expect(html).toContain(
      '<h2 id="StaffHeading-template--collection-staff__main" class="staff-collection__card-heading heading">This collection is for Fernhill teams</h2>',
    );
    expect(html).toContain(
      '<form method="post" action="/account/login" accept-charset="UTF-8" class="staff-collection__form">',
    );
    expect(html).toContain('<input type="hidden" name="return_to" value="/collections/staff-uniforms">');
    expect(html).toContain(
      '<label class="staff-collection__label" for="StaffEmail-template--collection-staff__main">Work email</label>',
    );
    expect(html).toContain('type="email" name="customer[email]" placeholder="you@restaurant.com" autocomplete="email"');
    expect(html).toContain(
      '<button type="submit" class="button button--dark button--full">Send me a sign-in code</button>',
    );
    expect(html).toContain(
      'Is your team not set up yet? <a href="/pages/for-teams" class="staff-collection__note-link">Set up a team store</a>',
    );
  });

  it('blurs placeholder photos that are hidden from screen readers', async () => {
    const html = main(await page(customer));
    expect(html).toContain('<ul class="staff-collection__ghosts" role="list" aria-hidden="true">');
    expect(html.match(/class="staff-collection__ghost"/g)).toHaveLength(4);
    expect(html).toContain('team.jpg');
    expect(html).not.toContain('class="product-card"');
  });

  it("never prints the staff products' names, links, photos or prices", async () => {
    const html = await page(customer);
    expect(staffProducts).toHaveLength(4);
    for (const product of staffProducts) {
      expect(html, product.title).not.toContain(product.title);
      expect(html, product.handle).not.toContain(`/products/${product.handle}`);
      for (const image of product.images) expect(html, image.file).not.toContain(image.file);
    }
    expect(main(html)).not.toMatch(/\$\d/);
    expect(html).not.toContain('Uniforms for Fernhill teams, paid from your staff allowance.');
  });

  it('marks the collection as staff only next to its title', async () => {
    const html = main(await page(customer));
    expect(html).toMatch(
      /<h1 class="staff-collection__title heading heading--lg">Staff Uniforms <span class="badge badge--staff staff-collection__badge"><svg class="icon icon--lock"[^>]*>.*?<\/svg> ?Staff only<\/span><\/h1>/,
    );
  });
});

describe('staff collection, signed in as staff', () => {
  it('shows the products with their prices', async () => {
    const html = main(await page('staff'));
    expect(html.match(/class="product-card"/g)).toHaveLength(4);
    for (const product of staffProducts) expect(html).toContain(`>${product.title}</a>`);
    expect(html).toContain('<span class="price">$52</span>');
    expect(html).not.toContain('staff-collection__card');
    expect(html).not.toContain('Staff price');
  });

  it('shows the description and the app block, but no placeholders', async () => {
    const html = main(await page('staff'));
    expect(html).toContain('Uniforms for Fernhill teams, paid from your staff allowance.');
    expect(html).toContain(
      '<div class="staff-collection__app"><div id="shopify-block-allowance" class="shopify-block shopify-app-block">',
    );
    expect(html).not.toContain('staff-collection__ghost');
  });
});

describe('staff collection, signed in without the staff tag', () => {
  it('says which account is signed in', async () => {
    const html = main(await page('regular'));
    expect(html).toContain("You're signed in as sam@example.com, which isn't on a Fernhill team.");
  });
});
