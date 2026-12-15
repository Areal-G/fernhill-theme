import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { renderPage, squish } from '../support/theme.ts';

const route: Route = { name: 'page', template: 'page', path: '/pages/repairs', page: 'repairs' };

async function part(key: 'announcement' | 'header' | 'footer', overrides: Partial<Route> = {}) {
  const html = squish(await renderPage({ ...route, ...overrides }));
  const group = key === 'footer' ? 'footer-group' : 'header-group';
  const start = html.indexOf(`id="shopify-section-sections--${group}__${key}"`);
  expect(start, `${key} section`).toBeGreaterThan(-1);
  const next = html.slice(start + 1).search(/id="shopify-section-|<!-- END sections/);
  return html.slice(start, start + 1 + next);
}

describe('announcement bar', () => {
  it('joins the messages with a dot that screen readers skip', async () => {
    const html = await part('announcement');
    expect(html).toContain('role="region" aria-label="Announcements"');
    expect(html).toContain(
      '<span class="announcement-bar__message">Free shipping over $75</span><span class="announcement-bar__separator" aria-hidden="true"> · </span>',
    );
    expect(html).toContain(
      '<a href="/pages/repairs" class="announcement-bar__link">Free repairs for a year on all workwear</a>',
    );
  });
});

describe('header', () => {
  it('lists the main menu and marks the current page', async () => {
    const html = await part('header', { path: '/collections/workwear', template: '404' });
    expect(html).toContain('<nav class="header__nav" aria-label="Main">');
    expect(html.match(/class="header__nav-link"/g)).toHaveLength(5);
    expect(html).toContain('<a href="/collections/workwear" class="header__nav-link" aria-current="page">Workwear</a>');
    expect(html).toContain('<a href="/collections/kitchen" class="header__nav-link">Kitchen</a>');
    expect(html).toContain('<a href="/pages/for-teams" class="header__nav-link">For teams</a>');
  });

  it('shows the logo with its tagline', async () => {
    expect(await part('header')).toContain(
      '<a href="/" class="header__logo"><span class="header__logo-name">Fernhill</span><span class="header__logo-tagline">Supply Co.</span></a>',
    );
  });

  it('counts the bag in the label and the bubble', async () => {
    expect(await part('header')).toContain('aria-label="Bag, 2 items"');
    const staff = await part('header', { cart: 'staff-bag' });
    expect(staff).toContain('aria-label="Bag, 5 items"');
    expect(staff).toContain('<span class="header__bag-count" aria-hidden="true" data-cart-count>5</span>');
  });

  it('hides the bubble for an empty bag', async () => {
    const html = await part('header', { cart: 'empty' });
    expect(html).toContain('aria-label="Bag, empty"');
    expect(html).not.toContain('data-cart-count');
  });

  // assets/section-html.js finds the header section and swaps the bag link through these hooks.
  it('keeps the bag link hooks that cart scripts update', async () => {
    const html = await part('header', { cart: 'staff-bag' });
    expect(html.match(/data-cart-bag/g)).toHaveLength(1);
    expect(html).toMatch(/<a href="\/cart" [^>]*aria-label="Bag, 5 items" data-cart-bag>/);
    expect(html).toMatch(/data-cart-bag>[\s\S]*data-cart-count>5</);
  });

  it('links to sign in for guests and to the account for customers', async () => {
    const guest = await part('header');
    expect(guest).toContain('href="/account/login" class="header__icon-button header__account" aria-label="Sign in"');
    const signedIn = await part('header', { customer: 'regular' });
    expect(signedIn).toContain('href="/account" class="header__icon-button header__account" aria-label="Account"');
  });

  it('searches products with a labelled form that works without JavaScript', async () => {
    const html = await part('header');
    expect(html).toContain('<form action="/search" method="get" role="search"');
    expect(html).toContain('<label class="visually-hidden" for="HeaderSearch">Search the shop</label>');
    expect(html).toContain('name="q"');
  });

  it('opens the phone menu from a details element with the same links', async () => {
    const html = await part('header');
    expect(html).toContain('<header-drawer class="header__drawer"><details class="header__disclosure">');
    expect(html.match(/class="menu-drawer__link"/g)).toHaveLength(5);
  });

  it('leaves an empty slot for the app embed for guests and fills it for staff', async () => {
    expect(await part('header')).toContain('<div class="header__app-slot" data-app-slot="header"></div>');
    const staff = await part('header', { customer: 'staff' });
    expect(staff).toMatch(/data-app-slot="header"><span class="app-allowance-pill">.*\$177 to spend/);
  });

  it('loads its script with defer', async () => {
    expect(await part('header')).toContain('<script src="/assets/header-drawer.js" type="module" defer></script>');
  });
});

describe('footer', () => {
  it('has three labelled link columns', async () => {
    const html = await part('footer');
    for (const [id, heading] of [
      ['shop', 'Shop'],
      ['teams', 'Teams'],
      ['help', 'Help'],
    ]) {
      expect(html).toContain(
        `<nav class="footer__column" aria-labelledby="FooterHeading-${id}"><h2 id="FooterHeading-${id}" class="footer__heading">${heading}</h2>`,
      );
    }
    expect(html).toContain('<a href="/products/gift-card" class="footer__link">Gift cards</a>');
    expect(html).toContain('<a href="/policies/refund-policy" class="footer__link">Returns</a>');
  });

  it('signs people up for new drops through the customer form', async () => {
    const html = await part('footer');
    expect(html).toContain('<form method="post" action="/contact#FooterNewsletter" id="FooterNewsletter"');
    expect(html).toContain('<input type="hidden" name="form_type" value="customer">');
    expect(html).toContain('<input type="hidden" name="contact[tags]" value="newsletter">');
    expect(html).toContain('<label class="visually-hidden" for="FooterNewsletterEmail">Email</label>');
    expect(html).toContain('placeholder="Email for new drops"');
    expect(html).toContain('>Join</button>');
    expect(html).not.toContain('newsletter__message');
  });

  it('shows the error next to the field', async () => {
    const html = await part('footer', { forms: { customer: { errors: { email: 'is invalid' } } } });
    expect(html).toContain('aria-invalid="true" aria-describedby="FooterNewsletterMessage"');
    expect(html).toContain('role="alert">Enter an email address like name@example.com.</p>');
  });

  it('confirms a sign-up', async () => {
    const html = await part('footer', { forms: { customer: { postedSuccessfully: true } } });
    expect(html).toContain(`role="status">Thanks. You're on the list for new drops.</p>`);
  });

  it('ends with the copyright line and the legal menu', async () => {
    const html = await part('footer');
    expect(html).toContain(`© ${String(new Date().getFullYear())} Fernhill Supply Co.<`);
    expect(html).not.toMatch(/demo store/i);
    expect(html).toContain('<nav aria-label="Legal"><ul class="footer__legal" role="list">');
    expect(html).toContain('>Accessibility</a>');
  });

  it('shows social links only when they are set', async () => {
    expect(await part('footer')).not.toContain('footer__social');
  });
});
