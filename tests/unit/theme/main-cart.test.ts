import { describe, expect, it } from 'vitest';
import type { Route } from '../../../tools/preview/routes/types.ts';
import { templateSection } from '../support/sections.ts';

const guestBag: Route = { name: 'cart', template: 'cart', path: '/cart', cart: 'staff-bag' };

/** Staff with four caps and a scarf, unless the overrides say otherwise. */
const main = (overrides: Partial<Route> = {}) =>
  templateSection({ ...guestBag, customer: 'staff', ...overrides }, 'main');
const guest = (cart: string) => templateSection({ ...guestBag, cart }, 'main');

describe('main-cart', () => {
  it('posts quantities to /cart, so the bag works without JavaScript', async () => {
    const html = await main();
    expect(html).toContain('<form method="post" action="/cart" id="CartForm-template--cart__main"');
    expect(html.match(/name="updates\[\]"/g)).toHaveLength(2);
    expect(html).toContain(
      '<button type="submit" name="update" class="button button--light button--full main-cart__update">Update bag</button>',
    );
    expect(html).toContain(
      'name="checkout" class="button button--dark button--full main-cart__checkout" data-checkout>Check out</button>',
    );
  });

  it('lists each line with its photo, options, price, stepper and remove link', async () => {
    const html = await main();
    expect(html).toContain(
      '<h2 class="cart-line__title"><a href="/products/line-cook-cap?variant=103001">Line cook cap</a></h2>',
    );
    expect(html).toContain('<span class="cart-line__price price">$72.00</span>');
    expect(html).toContain('<p class="cart-line__options">Washed grey · One size</p>');
    expect(html).toContain(
      '<label class="visually-hidden" for="Quantity-template--cart__main-1">Quantity of Line cook cap</label>',
    );
    expect(html).toMatch(/name="updates\[\]" value="4" min="0"/);
    // The bag's steppers use the snippet's default, small size.
    expect(html.match(/<quantity-input class="quantity quantity--small">/g)).toHaveLength(2);
    expect(html).toContain(
      '<a href="/cart/change?line=2&quantity=0" class="cart-line__remove" data-remove>Remove<span class="visually-hidden"> Wool scarf</span></a>',
    );
    expect(html).toContain('data-reason="Change Line cook cap to check out."');
  });

  it('keeps hidden places for line errors, the banner and the checkout reason', async () => {
    const html = await main();
    expect(html).toContain('id="LineError-template--cart__main-1" data-line-error hidden>');
    expect(html).toContain('class="main-cart__banner" data-cart-banner hidden>');
    expect(html).toContain('id="CheckoutReason-template--cart__main" data-checkout-reason hidden></p>');
    expect(html).toContain('<p class="visually-hidden" role="status" data-cart-status></p>');
  });

  it('sums up the order, with free shipping from $75 and the app block in between', async () => {
    const html = await main();
    expect(html).toContain('<span>Subtotal</span><span>$102.00</span>');
    expect(html).toContain('<span>Shipping</span><span>Free</span>');
    expect(html).toContain('Paid from your allowance');
    expect(html).toContain('<span>Total</span><span>$102.00</span>');
    expect(html.indexOf('Paid from your allowance')).toBeLessThan(html.indexOf('<span>Total</span>'));
  });

  it('says shipping is worked out at checkout under $75, and leaves the app block empty for guests', async () => {
    const html = await guest('one-cap');
    expect(html).toContain('<span>Shipping</span><span>Calculated at checkout</span>');
    expect(html).not.toContain('Paid from your allowance');
  });

  it('shows a way back to the shop when the bag is empty', async () => {
    const html = await guest('empty');
    expect(html).toContain('<h1 class="main-cart__title heading">Your bag is empty</h1>');
    expect(html).toContain('href="/collections/all"');
    expect(html).toContain('Keep shopping');
    expect(html).not.toContain('<cart-items');
    expect(html).not.toContain('<form');
  });
});
