import { expect, test, type Page } from '@playwright/test';
import { CAP_MESSAGE } from '../e2e/helpers/cart.ts';
import { bagLine, bagLink, viewAsStaff } from './helpers.ts';

const checkout = (page: Page) => page.getByRole('button', { name: 'Check out' });

test('a first visit starts with the sample bag, and the header counts it', async ({ page }) => {
  await page.goto('/');
  await expect(bagLink(page)).toHaveAccessibleName('Bag, 4 items');
});

test('adds to the bag from a product page and keeps it after a reload', async ({ page }) => {
  await page.goto('/products/classic-chef-jacket');
  await page
    .getByRole('button', { name: /^Add to bag/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(bagLink(page)).toHaveAccessibleName('Bag, 5 items');

  await page.reload();
  await expect(bagLink(page)).toHaveAccessibleName('Bag, 5 items');
  await bagLink(page).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(bagLine(page, 'Classic chef jacket')).toContainText('White · XS');
  await expect(page.locator('[data-line]')).toHaveCount(3);
});

test('changes a quantity and removes a line, and the bag stays that way after a reload', async ({ page }) => {
  await page.goto('/cart');
  const cap = bagLine(page, 'Line cook cap');
  await cap.getByRole('button', { name: 'Increase quantity of Line cook cap' }).click();
  await expect(cap.getByRole('spinbutton', { name: 'Quantity of Line cook cap' })).toHaveValue('4');
  await expect(cap).toContainText('$72.00');
  await expect(bagLink(page)).toHaveAccessibleName('Bag, 5 items');

  await page.getByRole('link', { name: 'Remove Wool scarf' }).click();
  await expect(bagLine(page, 'Wool scarf')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Bag updated.' })).toHaveText('Bag updated. Bag, 4 items');

  await page.reload();
  await expect(bagLine(page, 'Line cook cap').getByRole('spinbutton')).toHaveValue('4');
  await expect(bagLine(page, 'Wool scarf')).toHaveCount(0);
  await expect(page.getByText('$72.00').first()).toBeVisible();
});

test('emptying the bag shows the empty bag, also after a reload', async ({ page }) => {
  await page.goto('/cart');
  await page.getByRole('link', { name: 'Remove Line cook cap' }).click();
  await expect(bagLine(page, 'Line cook cap')).toHaveCount(0);
  await page.getByRole('link', { name: 'Remove Wool scarf' }).click();
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
  await expect(bagLink(page)).toHaveAccessibleName('Bag, empty');
});

test('checkout shows a note instead of leaving the bag', async ({ page }) => {
  await page.goto('/cart');
  await checkout(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Checkout' })).toHaveText(
    'Checkout is turned off on this site.',
  );
  await expect(page).toHaveURL(/\/cart$/);
});

test('staff: the Staff Store limit refuses a fourth cap and holds checkout until it is fixed', async ({
  page,
  context,
  baseURL,
}) => {
  await viewAsStaff(context, baseURL);
  await page.goto('/cart');
  await expect(page.getByText('Paid from your allowance')).toBeVisible();
  const cap = bagLine(page, 'Line cook cap');
  await cap.getByRole('button', { name: 'Increase quantity of Line cook cap' }).click();
  await expect(cap).toContainText(CAP_MESSAGE);
  await expect(checkout(page)).toHaveAttribute('aria-disabled', 'true');

  await cap.getByRole('button', { name: 'Decrease quantity of Line cook cap' }).click();
  await expect(cap.getByRole('spinbutton')).toHaveValue('2');
  await expect(page.getByText(CAP_MESSAGE)).toHaveCount(0);
  await expect(checkout(page)).toHaveAttribute('aria-disabled', 'false');
});

test('staff: adding past the limit on a product page shows the Staff Store message', async ({
  page,
  context,
  baseURL,
}) => {
  await viewAsStaff(context, baseURL);
  await page.goto('/products/line-cook-cap');
  await page
    .getByRole('button', { name: /^Add to bag/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(
    page.getByText('You can buy up to 3 with your staff account.').filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(bagLink(page)).toHaveAccessibleName('Bag, 4 items');
});
