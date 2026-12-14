import { defineRoutes } from './types.ts';

export default defineRoutes([
  { name: '404', template: '404', path: '/404', title: 'Page not found' },
  { name: 'page', template: 'page', path: '/pages/repairs', page: 'repairs' },
  // A page that is in the main menu, so the header marks it as the current page.
  { name: 'page-for-teams', template: 'page', path: '/pages/for-teams', page: 'for-teams' },
]);
