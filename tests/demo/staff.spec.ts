import { expect, test } from '@playwright/test';
import { allowancePill } from './helpers.ts';

test('every visitor sees the shop as a signed-in staff member', async ({ page }) => {
  await page.goto('/');
  await expect(allowancePill(page)).toHaveCount(1);
  await expect(page.getByText('$177 left to spend')).toBeVisible();

  await page.goto('/collections/staff-uniforms');
  await expect(page.getByRole('button', { name: 'Send me a sign-in code' })).toHaveCount(0);
  await expect(allowancePill(page)).toHaveCount(1);
});

test('the bar says so, and has no switch to the shopper view', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByRole('complementary', { name: 'Staff view' });
  await expect(bar).toContainText('signed in as a staff member');
  await expect(bar.getByRole('button')).toHaveCount(0);
  await expect(page.getByText('View as')).toHaveCount(0);
});

test('the sign-in pages open the account, and Sign out stays put with a note', async ({ page }) => {
  await page.goto('/account/login');
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole('link', { name: 'Sign out' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Signing out' })).toHaveText(
    'Signing out is turned off on this site.',
  );
  await expect(page).toHaveURL(/\/account$/);
});

test('the bar links to the admin side, the Staff Store app, in a new tab', async ({ page }) => {
  await page.goto('/');
  const admin = page.getByRole('link', { name: 'Admin side' });
  await expect(admin).toBeVisible();
  await expect(admin).toHaveAttribute('href', 'https://fernhill-store.arealjagema.com');
  await expect(admin).toHaveAttribute('target', '_blank');
});
