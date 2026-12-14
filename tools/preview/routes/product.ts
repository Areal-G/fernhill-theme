import { defineRoutes } from './types.ts';

export default defineRoutes([
  { name: 'product', template: 'product', path: '/products/classic-chef-jacket', product: 'classic-chef-jacket' },
  // 3XL is sold out in every colour: the size is struck through and the add button says so.
  {
    name: 'product-sold-out',
    template: 'product',
    path: '/products/classic-chef-jacket',
    product: 'classic-chef-jacket',
    variant: 'White / 3XL',
  },
  // Signed-in staff see the Staff Store app's allowance box above the add button.
  {
    name: 'product-staff',
    template: 'product',
    path: '/products/classic-chef-jacket',
    product: 'classic-chef-jacket',
    variant: 'White / M',
    customer: 'staff',
    cart: 'staff-bag',
  },
  // Four caps where staff may buy three. Shopify only says so when the quantity changes (a 422 from
  // /cart/change.js), so the page renders without the error; the e2e and screenshot specs show it.
  { name: 'cart-over-limit', template: 'cart', path: '/cart', customer: 'staff', cart: 'staff-bag' },
  { name: 'cart', template: 'cart', path: '/cart', customer: 'staff', cart: 'staff-bag-within-limit' },
  { name: 'cart-empty', template: 'cart', path: '/cart', cart: 'empty' },
  { name: 'login', template: 'customers/login', path: '/account/login' },
  {
    name: 'login-error',
    template: 'customers/login',
    path: '/account/login',
    forms: { customer_login: { errors: { form: 'Incorrect email or password.' } } },
  },
  { name: 'register', template: 'customers/register', path: '/account/register' },
  // Staff see the Staff Store app's allowance card above their orders.
  { name: 'account', template: 'customers/account', path: '/account', customer: 'staff' },
  {
    name: 'order',
    template: 'customers/order',
    path: '/account/orders/1042',
    customer: 'staff',
    order: '#1042',
  },
  { name: 'addresses', template: 'customers/addresses', path: '/account/addresses', customer: 'staff' },
]);
