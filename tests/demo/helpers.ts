import type { Locator, Page } from '@playwright/test';

export function bagLink(page: Page): Locator {
  return page.getByRole('link', { name: /^Bag, / });
}

export function bagLine(page: Page, product: string): Locator {
  return page.locator('[data-line]').filter({ has: page.getByRole('heading', { name: product }) });
}

/** The Staff Store allowance pill, which the header shows only to signed-in staff. */
export function allowancePill(page: Page): Locator {
  return page.locator('.app-allowance-pill');
}
