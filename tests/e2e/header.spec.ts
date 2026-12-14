import { expect, test } from '@playwright/test';
import { menuToggle, searchToggle } from './helpers/header.ts';

test.describe('header on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 990, 'desktop layout only');

  test('links the main menu and marks the current page', async ({ page }) => {
    await page.goto('/pages/for-teams');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link')).toHaveText(['Kitchen', 'Workwear', 'Coffee', 'Tools', 'For teams']);
    await expect(nav.getByRole('link', { name: 'For teams' })).toHaveAttribute('aria-current', 'page');
    await expect(menuToggle(page)).toBeHidden();
  });

  test('opens the search panel, focuses the field and closes on Escape', async ({ page }) => {
    await page.goto('/pages/repairs');
    const toggle = searchToggle(page);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const field = page.getByRole('searchbox', { name: 'Search the shop' });
    await expect(field).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(field).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test('searches for products', async ({ page }) => {
    await page.goto('/pages/repairs');
    await searchToggle(page).click();
    await page.getByRole('searchbox', { name: 'Search the shop' }).fill('apron');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/search\?q=apron&type=product$/);
  });

  test('closes the search panel on a click outside', async ({ page }) => {
    await page.goto('/pages/repairs');
    await searchToggle(page).click();
    await page.locator('main h1').click();
    await expect(page.getByRole('searchbox', { name: 'Search the shop' })).toBeHidden();
  });

  test('names the bag link with its count', async ({ page }) => {
    await page.goto('/pages/repairs');
    await expect(page.getByRole('link', { name: 'Bag, 2 items' })).toHaveAttribute('href', '/cart');
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account/login');
  });
});

test.describe('header on phones', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 990, 'phone layout only');

  test('shows the menu button, logo, search and bag only', async ({ page }) => {
    await page.goto('/pages/repairs');
    await expect(menuToggle(page)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Bag, 2 items' })).toBeVisible();
  });

  test('opens the menu drawer and keeps focus inside it', async ({ page }) => {
    await page.goto('/pages/repairs');
    const toggle = menuToggle(page);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const drawer = page.getByRole('navigation', { name: 'Menu' });
    await expect(drawer.getByRole('link', { name: 'Kitchen' })).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(drawer.getByRole('link', { name: 'Sign in' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
  });

  test('locks the page behind the open drawer', async ({ page }) => {
    await page.goto('/pages/repairs');
    await menuToggle(page).click();
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
    await menuToggle(page).click();
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  });

  test('closes the drawer on Escape and returns focus', async ({ page }) => {
    await page.goto('/pages/repairs');
    const toggle = menuToggle(page);
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Menu' })).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('follows a link from the drawer', async ({ page }) => {
    await page.goto('/pages/repairs');
    await menuToggle(page).click();
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'For teams' }).click();
    await expect(page).toHaveURL(/\/pages\/for-teams$/);
  });

  test('shows only the first announcement', async ({ page }) => {
    await page.goto('/pages/repairs');
    const bar = page.getByRole('region', { name: 'Announcements' });
    await expect(bar.getByText('Free shipping over $75')).toBeVisible();
    await expect(bar.getByText('Free repairs for a year on all workwear')).toBeHidden();
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the menu or search still opens', async ({ page, viewport }) => {
    await page.goto('/pages/repairs');
    if ((viewport?.width ?? 0) < 990) {
      await menuToggle(page).click();
      await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Kitchen' })).toBeVisible();
    } else {
      await searchToggle(page).click();
      await expect(page.getByRole('searchbox', { name: 'Search the shop' })).toBeVisible();
    }
  });
});
