import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './helpers/axe.ts';

const COLLECTION = '/collections/workwear';

/**
 * The preview serves one page per URL and ignores section_id, so section requests are answered with
 * the pre-rendered filtered page; the script picks the section out of it, as from Shopify's answer.
 */
async function answerSectionRequests(page: Page, routeName: string): Promise<string[]> {
  const requested: string[] = [];
  await page.route(/section_id=/, async (route) => {
    requested.push(route.request().url());
    const answer = await route.fetch({ url: new URL(`/_/${routeName}`, route.request().url()).href });
    await route.fulfill({ response: answer });
  });
  return requested;
}

function products(page: Page) {
  return page.getByRole('heading', { name: 'Products', exact: true });
}

test.describe('collection filters on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 990, 'desktop layout only');

  test('applying a filter updates the URL and loads the section in place', async ({ page }) => {
    await page.goto(COLLECTION);
    const requested = await answerSectionRequests(page, 'collection-filtered');
    const filters = page.getByRole('region', { name: 'Filters' });
    await filters.getByRole('checkbox', { name: /^Jackets/ }).check();

    await expect(page).toHaveURL(/\/collections\/workwear\?filter\.p\.product_type=Jacket&sort_by=best-selling$/);
    await expect(page.getByRole('list', { name: 'Active filters' })).toBeVisible();
    expect(requested[0]).toContain('section_id=template--collection__main');
    await expect(filters.getByRole('checkbox', { name: /^Jackets/ })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'products' })).toHaveText('48 products');
  });

  test('changing the sort puts it in the URL', async ({ page }) => {
    await page.goto(COLLECTION);
    await answerSectionRequests(page, 'collection');
    await page.getByLabel('Sort:').selectOption('price-ascending');
    await expect(page).toHaveURL(/sort_by=price-ascending/);
  });

  test('removing an active filter follows its link and moves focus to the results', async ({ page }) => {
    await page.goto('/_/collection-filtered');
    await answerSectionRequests(page, 'collection');
    await page.getByRole('link', { name: 'Remove filter: Jackets' }).click();
    await expect(page).toHaveURL(/filter\.v\.option\.size=M/);
    await expect(page).not.toHaveURL(/product_type/);
    await expect(products(page)).toBeFocused();
  });

  test('page links load the next page in place', async ({ page }) => {
    await page.goto(COLLECTION);
    await answerSectionRequests(page, 'collection-page-2');
    await page.getByRole('link', { name: 'Page 2' }).click();
    await expect(page).toHaveURL(/\?page=2$/);
    await expect(page.getByRole('link', { name: 'Previous page' })).toBeVisible();
    await expect(products(page)).toBeFocused();
  });

  test('the type shortcuts mark the current type', async ({ page }) => {
    await page.goto('/_/collection-filtered');
    const types = page.getByRole('navigation', { name: 'Product types' });
    await expect(types.getByRole('link', { name: 'Jackets' })).toHaveAttribute('aria-current', 'page');
    await expect(types.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
  });
});

test.describe('collection filters without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the filter form submits as a plain GET form', async ({ page }) => {
    await page.goto(COLLECTION);
    await page.getByRole('checkbox', { name: /^Aprons/ }).check();
    await page.getByRole('button', { name: 'Show results' }).click();
    await expect(page).toHaveURL(/\/collections\/workwear\?filter\.p\.product_type=Apron&filter\.v\.price\.gte=&/);
  });

  test('the sort applies with its own button', async ({ page }) => {
    await page.goto(COLLECTION);
    await page.getByLabel('Sort:').selectOption('title-ascending');
    await page.getByRole('button', { name: 'Sort', exact: true }).click();
    await expect(page).toHaveURL(/sort_by=title-ascending/);
  });
});

test.describe('collection filters on phones', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 990, 'phone layout only');

  test('the filter drawer opens from the keyboard, traps focus and closes on Escape', async ({ page }) => {
    await page.goto(COLLECTION);
    const toggle = page.getByRole('button', { name: 'Filters', exact: true });
    const drawer = page.getByRole('dialog', { name: 'Filters' });
    await expect(drawer).toBeHidden();

    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(drawer).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const close = drawer.getByRole('button', { name: 'Close filters' });
    await expect(close).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(drawer.getByRole('link', { name: 'Clear all' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(drawer.getByRole('button', { name: 'Show results' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(drawer.getByRole('link', { name: 'Clear all' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('choosing a size in the drawer and showing results closes it', async ({ page }) => {
    await page.goto(COLLECTION);
    await answerSectionRequests(page, 'collection-filtered');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Filters' });
    await drawer.getByText('M', { exact: true }).click();
    await expect(page).toHaveURL(/filter\.v\.option\.size=M/);
    await drawer.getByRole('button', { name: 'Show results' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('button', { name: 'Filters (5)' })).toBeFocused();
  });

  test('the open drawer has no accessibility violations', async ({ page }) => {
    await page.goto('/_/collection-filtered');
    await page.getByRole('button', { name: 'Filters (5)' }).click();
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('staff-only collection', () => {
  test('signed out, it shows the sign-in card and none of the products', async ({ page }) => {
    await page.goto('/collections/staff-uniforms');
    await expect(page.getByRole('heading', { name: 'This collection is for Fernhill teams' })).toBeVisible();
    const email = page.getByRole('textbox', { name: 'Work email' });
    await expect(email).toHaveAttribute('type', 'email');
    await expect(page.getByRole('button', { name: 'Send me a sign-in code' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Set up a team store' })).toHaveAttribute('href', '/pages/for-teams');
    await expect(page.locator('main a[href^="/products/"]')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('Staff chef jacket');
  });

  test('signed out, the sign-in form needs an email and posts to the customer login', async ({ page }) => {
    await page.goto('/collections/staff-uniforms');
    const form = page.locator('form.staff-collection__form');
    await expect(form).toHaveAttribute('action', '/account/login');
    await expect(form).toHaveAttribute('method', 'post');
    await page.getByRole('button', { name: 'Send me a sign-in code' }).click();
    await expect(page.getByRole('textbox', { name: 'Work email' })).toBeFocused();
    await expect(page).toHaveURL(/\/collections\/staff-uniforms$/);
  });

  test('signed in as staff, it lists the uniforms', async ({ page }) => {
    await page.goto('/_/collection-staff-signed-in');
    const grid = page.locator('main .product-grid');
    await expect(grid.getByRole('link')).toHaveText([
      'Fernhill staff jacket',
      'Staff chef jacket',
      'Staff bib apron',
      'Staff line cap',
    ]);
    await expect(page.getByRole('heading', { name: 'This collection is for Fernhill teams' })).toHaveCount(0);
  });
});
