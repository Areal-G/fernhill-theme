// Code run in the page is passed as strings, because the test code is typed for Node and has no DOM types.
import { expect, test, type Page } from '@playwright/test';
import { headerWithCount, json, sentJson } from './helpers/cart.ts';

/** Which photo the gallery track shows, counted from 0. */
const CURRENT_PHOTO =
  "(track => Math.round(track.scrollLeft / track.clientWidth))(document.querySelector('[data-gallery-track]'))";

const sizeButton = (page: Page, size: string) =>
  page.locator('label.variant-picker__button', { hasText: new RegExp(`^${size}`) });

test.beforeEach(async ({ page }) => {
  await page.goto('/_/product');
});

test('choosing a size updates the address, the label and the add button', async ({ page }) => {
  await sizeButton(page, 'M').click();
  await expect(page).toHaveURL(/\?variant=101003$/);
  await expect(page.getByRole('group', { name: /^Size/ })).toContainText('Size: M');
  await expect(page.getByRole('radio', { name: 'M', exact: true })).toBeChecked();
  await expect(page.locator('[data-variant-label]')).toHaveText('White · M');
});

test('3XL is sold out and cannot be chosen', async ({ page }) => {
  await expect(page.getByRole('radio', { name: /^3XL/ })).toBeDisabled();
  await expect(page.getByRole('radio', { name: /^3XL/ })).toHaveAccessibleName(/sold out$/);
});

test('adds the chosen size to the bag and updates the bag count', async ({ page }) => {
  const header = await headerWithCount(page, 3);
  let sent: Record<string, unknown> = {};
  await page.route('**/cart/add.js', async (route) => {
    sent = sentJson(route);
    await json(route, 200, { items: [{ id: 101003, quantity: 1 }], sections: { [header.id]: header.html } });
  });

  await sizeButton(page, 'M').click();
  // The buy row on desktop, the sticky bar on phones: whichever add button the shopper can see.
  await page.locator('[data-add-button]:visible').click();

  await expect(page.getByRole('link', { name: 'Bag, 3 items' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'is in your bag' })).toHaveText(
    'Classic chef jacket is in your bag. Bag, 3 items',
  );
  expect(sent).toMatchObject({ items: [{ id: 101003, quantity: 1 }], sections: header.id });
  await expect(page.locator('product-form')).toHaveAttribute('aria-busy', 'false');
});

test("shows the shop's reason when it refuses the add", async ({ page }) => {
  await page.route('**/cart/add.js', (route) =>
    json(route, 422, {
      status: 422,
      message: 'Cart Error',
      description: 'You can only add 2 Classic chef jacket to the cart.',
    }),
  );
  await sizeButton(page, 'M').click();
  await page.locator('[data-add-button]:visible').click();

  await expect(page.locator('[data-form-error]:visible')).toHaveText(
    'You can only add 2 Classic chef jacket to the cart.',
  );
  await expect(page.getByRole('link', { name: 'Bag, 2 items' })).toBeVisible();
});

test('works without JavaScript through the variant select', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/_/product');
  const select = page.getByRole('combobox', { name: 'Choose an option' });
  await expect(select).toBeVisible();
  await expect(select.locator('option[disabled]')).toHaveCount(3);
  await select.selectOption({ label: 'White / M · $45.00' });
  await expect(select).toHaveValue('101003');
  await context.close();
});

test.describe('desktop', () => {
  test.skip(({ isMobile, viewport }) => isMobile || (viewport?.width ?? 0) < 990, 'Thumbnails show on desktop');

  test('moves through the photos with the arrow keys on the thumbnails', async ({ page }) => {
    const thumbs = page.getByRole('button', { name: /^Show photo/ });
    await thumbs.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(thumbs.nth(1)).toBeFocused();
    await expect(thumbs.nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(thumbs.first()).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('End');
    await expect(thumbs.last()).toBeFocused();
    await expect.poll(() => page.evaluate(CURRENT_PHOTO)).toBe(3);
    await page.keyboard.press('ArrowRight');
    await expect(thumbs.first()).toBeFocused();
  });
});

test.describe('phone', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 750, 'The sticky bar is for phones');

  test('keeps an add bar at the bottom while scrolling, and swipes between photos', async ({ page }) => {
    const bar = page.locator('.main-product__sticky');
    await expect(bar).toBeVisible();
    // Halfway down the product details the bar still sits on the bottom edge of the screen.
    await page.getByText('Free 30-day returns').scrollIntoViewIfNeeded();
    const bottom: unknown = await page.evaluate(
      "Math.round(document.querySelector('.main-product__sticky').getBoundingClientRect().bottom)",
    );
    expect(bottom).toBe(page.viewportSize()?.height);

    // A swipe, as far as the page can tell: the track scrolls by one photo.
    await page.evaluate(
      "(track => track.scrollTo({ left: track.clientWidth, behavior: 'instant' }))(document.querySelector('[data-gallery-track]'))",
    );
    await expect(page.locator('[data-gallery-dot]').nth(1)).toHaveClass(/is-current/);
  });

  test('adds to the bag from the sticky bar', async ({ page }) => {
    const header = await headerWithCount(page, 3);
    await page.route('**/cart/add.js', (route) => json(route, 200, { sections: { [header.id]: header.html } }));
    await sizeButton(page, 'L').click();
    await expect(page.locator('[data-variant-label]')).toHaveText('White · L');
    await page.locator('.main-product__sticky').getByRole('button', { name: 'Add to bag' }).click();
    await expect(page.getByRole('link', { name: 'Bag, 3 items' })).toBeVisible();
  });
});
