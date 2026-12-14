import { expect, test } from '@playwright/test';
import { menuToggle } from './helpers/header.ts';
import { previewRoutes, routeUrl } from './helpers/routes.ts';

// A portrait tablet sits between the phone and desktop layouts (750px and 990px). One width is
// enough to catch a grid or toolbar that only breaks there, so this runs from the desktop project only.
const TABLET = { width: 768, height: 1024 };

test.describe('at tablet width', () => {
  test.use({ viewport: TABLET });

  for (const route of previewRoutes) {
    test(`${route.name} fits the screen and keeps the phone menu`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'runs once, from the desktop project');
      await page.goto(routeUrl(route));
      const overflow: unknown = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBe(0);
      await expect(menuToggle(page)).toBeVisible();
    });
  }
});
