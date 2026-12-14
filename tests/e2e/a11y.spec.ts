import { expect, test } from '@playwright/test';
import { menuToggle, searchToggle } from './helpers/header.ts';
import { expectNoAxeViolations } from './helpers/axe.ts';
import { previewRoutes, routeUrl } from './helpers/routes.ts';

// Every page in the route list, so each new page gets an accessibility check without extra work.
for (const route of previewRoutes) {
  test(`${route.name} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await page.goto(routeUrl(route));
    await expect(page.locator('main')).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test('the open phone menu and search panel have no violations', async ({ page, isMobile }, testInfo) => {
  await page.goto('/pages/repairs');
  if (testInfo.project.name === 'phone' || isMobile) {
    await menuToggle(page).click();
  } else {
    await searchToggle(page).click();
  }
  await expectNoAxeViolations(page);
});
