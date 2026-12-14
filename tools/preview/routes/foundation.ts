import { defineRoutes } from './types.ts';

export default defineRoutes([
  { name: '404', template: '404', path: '/404', title: 'Page not found' },
  { name: 'page', template: 'page', path: '/pages/repairs', page: 'repairs' },
]);
