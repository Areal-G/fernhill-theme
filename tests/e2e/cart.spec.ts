import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './helpers/axe.ts';
import { CAP_MESSAGE, mockStaffLimit } from './helpers/cart.ts';

const capLine = (page: Page) => page.getByRole('listitem').filter({ hasText: 'Line cook cap' });
const checkout = (page: Page) => page.getByRole('button', { name: 'Check out' });

test.beforeEach(async ({ page }) => {
  await page.goto('/_/cart-over-limit');
});

test('refuses a fifth cap, then lowering to 3 clears the error and allows checkout', async ({ page }) => {
  const sent = await mockStaffLimit(page);
  const quantity = capLine(page).getByRole('spinbutton', { name: 'Quantity of Line cook cap' });

  await capLine(page).getByRole('button', { name: 'Increase quantity of Line cook cap' }).click();
  await expect(capLine(page)).toContainText(CAP_MESSAGE);
  await expect(quantity).toHaveValue('4');
  await expect(quantity).toHaveAttribute('aria-invalid', '');
  await expect(page.getByText('One thing to change before checkout.')).toBeVisible();
  await expect(checkout(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(checkout(page)).toHaveAccessibleDescription('Change Line cook cap to check out.');
  await expectNoAxeViolations(page);

  // The button keeps focus so its reason is read out, but it does not leave the page.
  await checkout(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/_\/cart-over-limit$/);

  await capLine(page).getByRole('button', { name: 'Decrease quantity of Line cook cap' }).click();
  await expect(quantity).toHaveValue('3');
  await expect(page.getByText(CAP_MESSAGE)).toHaveCount(0);
  await expect(page.getByText('One thing to change before checkout.')).toBeHidden();
  await expect(checkout(page)).toHaveAttribute('aria-disabled', 'false');
  await expect(page.getByRole('link', { name: 'Bag, 4 items' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Bag updated.' })).toHaveText('Bag updated. Bag, 4 items');

  expect(sent).toMatchObject([
    { line: 1, quantity: 5 },
    { line: 1, quantity: 3 },
  ]);
});

test('typing a quantity saves it when the field changes', async ({ page }) => {
  const sent = await mockStaffLimit(page);
  const quantity = capLine(page).getByRole('spinbutton', { name: 'Quantity of Line cook cap' });
  await quantity.fill('3');
  await quantity.press('Tab');
  await expect(checkout(page)).toHaveAttribute('aria-disabled', 'false');
  expect(sent).toMatchObject([{ line: 1, quantity: 3 }]);
});

test('works without JavaScript: the quantities post to /cart with an Update button', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/_/cart-over-limit');
  await expect(page.getByRole('button', { name: 'Update bag' })).toBeVisible();
  await expect(page.locator('form[action="/cart"] input[name="updates[]"]')).toHaveCount(2);
  await context.close();
});

test('shows a way back to the shop when the bag is empty', async ({ page }) => {
  await page.goto('/_/cart-empty');
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Keep shopping' })).toHaveAttribute('href', '/collections/all');
});
