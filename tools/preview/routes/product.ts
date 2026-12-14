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
]);
