import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { templateSection } from '../support/sections.ts';

const route = (template: string, extra: Partial<Route> = {}): Route => ({
  name: template,
  template: `customers/${template}`,
  path: '/account',
  ...extra,
});

describe('customers/login', () => {
  it('signs in with email and password, with links to register and reset', async () => {
    const html = await templateSection(route('login'), 'main');
    expect(html).toContain('<form method="post" action="/account/login"');
    expect(html).toContain('<input type="hidden" name="form_type" value="customer_login">');
    expect(html).toMatch(
      /<label for="LoginEmail">Email<\/label><input id="LoginEmail" [^>]*type="email" name="customer\[email\]" autocomplete="email"/,
    );
    expect(html).toMatch(/name="customer\[password\]" autocomplete="current-password"/);
    expect(html).toContain('<a href="/account/register" class="link">Create an account</a>');
    expect(html).toContain('<form method="post" action="/account/recover"');
    expect(html).toContain('<details><summary class="link">Forgot your password?</summary>');
    expect(html).not.toContain('role="alert"');
  });

  it('lists errors in an alert above the fields', async () => {
    const html = await templateSection(
      route('login', { forms: { customer_login: { errors: { form: 'Incorrect email or password.' } } } }),
      'main',
    );
    expect(html).toContain('<div class="form-errors" role="alert">');
    expect(html).toContain('<li>Incorrect email or password.</li>');
    expect(html.indexOf('role="alert"')).toBeLessThan(html.indexOf('id="LoginEmail"'));
  });

  it('opens the reset form and confirms once the link is sent', async () => {
    const html = await templateSection(
      route('login', { forms: { recover_customer_password: { postedSuccessfully: true } } }),
      'main',
    );
    expect(html).toContain('<details open>');
    expect(html).toContain('role="status">Check your inbox');
  });
});

describe('customers/register', () => {
  it('creates an account with names, email and a described password', async () => {
    const html = await templateSection(route('register'), 'main');
    expect(html).toContain('<form method="post" action="/account"');
    expect(html).toContain('<input type="hidden" name="form_type" value="create_customer">');
    for (const field of ['first_name', 'last_name', 'email', 'password']) {
      expect(html).toContain(`name="customer[${field}]"`);
    }
    expect(html).toContain('autocomplete="new-password" aria-describedby="RegisterPasswordHint"');
    expect(html).toContain('<a href="/account/login" class="link">Sign in</a>');
  });
});

describe('customers/account', () => {
  const staff = route('account', { customer: 'staff' });

  it('greets the customer and links to sign out and addresses', async () => {
    const html = await templateSection(staff, 'main');
    expect(html).toContain('<h1 class="customer__title heading">Hi, Maya</h1>');
    expect(html).toContain('<a href="/account/logout" class="link">Sign out</a>');
    expect(html).toContain('maya@harbourkitchen.example');
    expect(html).toContain('<a href="/account/addresses" class="link">Addresses (0)</a>');
  });

  it('shows the Staff Store allowance card above the orders', async () => {
    const html = await templateSection(staff, 'main');
    expect(html).toContain('My staff allowance');
    expect(html.indexOf('My staff allowance')).toBeLessThan(html.indexOf('Order history'));
  });

  it('lists each order with its link, date, statuses and total', async () => {
    const html = await templateSection(staff, 'main');
    expect(html).toContain(
      '<th scope="row"><a href="/account/orders/1042" class="link">#1042<span class="visually-hidden"> details</span></a></th><td>Nov 18, 2026</td><td>Paid</td><td>Fulfilled</td><td class="customer-table__number price">$142.00</td>',
    );
    expect(html).toContain('<td>Dec 3, 2026</td><td>Paid</td><td>Unfulfilled</td>');
  });

  it('says so when there are no orders', async () => {
    const html = await templateSection(route('account', { customer: 'regular' }), 'main');
    expect(html).toContain("You haven't placed any orders yet.");
    expect(html).not.toContain('My staff allowance');
  });
});

describe('customers/order', () => {
  it('shows the order with its lines and totals', async () => {
    const html = await templateSection(
      route('order', { path: '/account/orders/1042', customer: 'staff', order: '#1042' }),
      'main',
    );
    expect(html).toContain('<a href="/account" class="customer__back link">Back to your account</a>');
    expect(html).toContain('<h1 class="customer__title heading">Order #1042</h1>');
    expect(html).toContain('Placed on November 18, 2026 · Paid · Fulfilled');
    expect(html).toContain('Fernhill staff jacket</a><span class="customer-table__options">Olive · M</span>');
    expect(html).toMatch(/<td class="customer-table__number">2<\/td>/);
    expect(html).toContain(
      '<th scope="row" colspan="3">Total</th><td class="customer-table__number price">$142.00</td>',
    );
  });
});

describe('customers/addresses', () => {
  it('invites the first address and posts new ones to /account/addresses', async () => {
    const html = await templateSection(route('addresses', { customer: 'staff' }), 'main');
    expect(html).toContain('No saved addresses yet.');
    expect(html).toContain('<form method="post" action="/account/addresses"');
    for (const field of ['first_name', 'last_name', 'address1', 'city', 'zip', 'country']) {
      expect(html).toContain(`name="address[${field}]"`);
    }
    expect(html).toContain('<input type="checkbox" name="address[default]" value="1">');
  });
});
