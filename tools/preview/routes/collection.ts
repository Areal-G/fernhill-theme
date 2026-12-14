import { defineRoutes } from './types.ts';

// Collections, the staff-only collection, search and the collections list. The preview shows the
// state each URL describes (checked filters, the page number) without filtering the products.
export default defineRoutes([
  { name: 'collection', template: 'collection', path: '/collections/workwear', collection: 'workwear' },
  {
    name: 'collection-filtered',
    template: 'collection',
    path: '/collections/workwear',
    collection: 'workwear',
    query: {
      'filter.p.product_type': 'Jacket',
      'filter.v.option.size': ['M', 'L'],
      'filter.v.option.colour': 'Sage',
      'filter.v.price.lte': '80',
      sort_by: 'price-ascending',
    },
  },
  {
    // What a shopper gets after ticking Jackets: the e2e tests load it through ?section_id=.
    name: 'collection-jackets',
    template: 'collection',
    path: '/collections/workwear',
    collection: 'workwear',
    query: { 'filter.p.product_type': 'Jacket', sort_by: 'best-selling' },
  },
  {
    name: 'collection-page-2',
    template: 'collection',
    path: '/collections/workwear',
    collection: 'workwear',
    query: { page: '2' },
  },
  {
    name: 'collection-staff',
    template: 'collection.staff',
    path: '/collections/staff-uniforms',
    collection: 'staff-uniforms',
    cart: 'empty',
  },
  {
    name: 'collection-staff-signed-in',
    template: 'collection.staff',
    path: '/collections/staff-uniforms',
    collection: 'staff-uniforms',
    customer: 'staff',
    cart: 'staff-bag',
  },
  { name: 'search', template: 'search', path: '/search', query: { q: 'apron', type: 'product' }, search: 'apron' },
  {
    name: 'search-empty',
    template: 'search',
    path: '/search',
    query: { q: 'tablecloth', type: 'product' },
    search: 'tablecloth',
  },
  { name: 'list-collections', template: 'list-collections', path: '/collections', title: 'Collections' },
]);
