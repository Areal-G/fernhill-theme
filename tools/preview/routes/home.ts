import { defineRoutes } from './types.ts';

export default defineRoutes([
  { name: 'home', template: 'index', path: '/', title: 'Fernhill Supply Co.' },
  // The home page as staff see it: the Staff Store app fills its block slots with their allowance.
  { name: 'home-staff', template: 'index', path: '/', title: 'Fernhill Supply Co.', customer: 'staff' },
]);
