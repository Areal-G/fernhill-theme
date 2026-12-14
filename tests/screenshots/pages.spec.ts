import path from 'node:path';
import { test } from '@playwright/test';
import { previewRoutes, routeUrl } from '../e2e/helpers/routes.ts';

const OUTPUT_DIR = path.join(import.meta.dirname, '../../docs/img');
const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
] as const;

// One full-page picture per route and screen size, for the README and for review against the boards.
for (const route of previewRoutes) {
  for (const viewport of VIEWPORTS) {
    test(`${route.name} at ${viewport.label} size`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(routeUrl(route));
      // A string, because the test code is typed for Node and has no DOM types.
      await page.evaluate('document.fonts.ready.then(() => true)');
      // A full-page capture keeps the first screen's viewport, so the phone's sticky Add to bag bar
      // would print in the middle of the page. A window as tall as the page puts it where a shopper
      // finds it after scrolling down: at the end.
      const height: unknown = await page.evaluate('document.documentElement.scrollHeight');
      if (typeof height === 'number' && height > viewport.height) {
        await page.setViewportSize({ width: viewport.width, height });
        await page.waitForFunction('[...document.images].every((image) => image.complete || !image.checkVisibility())');
      }
      await page.screenshot({
        path: path.join(OUTPUT_DIR, `${route.name}-${viewport.label}.png`),
        fullPage: true,
        animations: 'disabled',
        scale: 'css',
      });
    });
  }
}
