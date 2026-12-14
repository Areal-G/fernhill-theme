import { loadRoutes } from '../../../tools/preview/routes/index.ts';
import type { Route } from '../../../tools/preview/routes/types.ts';

/**
 * Every route in tools/preview/routes. Read from the route files rather than the build output,
 * because Playwright lists the tests before its web server builds the preview.
 */
export const previewRoutes: Route[] = await loadRoutes();

/** The URL that opens a route's page, whatever its path and query. */
export function routeUrl(route: Route): string {
  return `/_/${route.name}`;
}
