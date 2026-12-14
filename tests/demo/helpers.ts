import type { BrowserContext, Locator, Page } from '@playwright/test';
import { STAFF_COOKIE } from '../../tools/demo/redirects.ts';

/** Starts the visit as a signed-in staff member, as the "View as" switch leaves it. */
export async function viewAsStaff(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  await context.addCookies([{ name: STAFF_COOKIE, value: '1', url: baseURL ?? '' }]);
}

export function bagLink(page: Page): Locator {
  return page.getByRole('link', { name: /^Bag, / });
}

export function bagLine(page: Page, product: string): Locator {
  return page.locator('[data-line]').filter({ has: page.getByRole('heading', { name: product }) });
}
