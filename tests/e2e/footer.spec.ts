import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/pages/repairs');
});

test('lists three link columns under their headings', async ({ page }) => {
  const footer = page.getByRole('contentinfo');
  for (const [heading, links] of [
    ['Shop', ['Kitchen', 'Workwear', 'Coffee', 'Tools', 'Gift cards']],
    ['Teams', ['Staff stores', 'Trade accounts', 'Bulk orders', 'Embroidery']],
    ['Help', ['Shipping', 'Returns', 'Repairs', 'Size guide', 'Contact']],
  ] as const) {
    await expect(footer.getByRole('navigation', { name: heading }).getByRole('link')).toHaveText([...links]);
  }
  await expect(footer.getByRole('navigation', { name: 'Legal' }).getByRole('link')).toHaveText([
    'Privacy',
    'Terms',
    'Accessibility',
  ]);
});

test('ends with the shop name and year, with no demo wording', async ({ page }) => {
  const footer = page.getByRole('contentinfo');
  await expect(footer).toContainText(`© ${String(new Date().getFullYear())} Fernhill Supply Co.`);
  await expect(footer).not.toContainText(/demo/i);
});

test('asks for an email before joining the newsletter', async ({ page }) => {
  const email = page.getByRole('textbox', { name: 'Email' });
  await expect(email).toHaveAttribute('placeholder', 'Email for new drops');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(email).toHaveJSProperty('validity.valueMissing', true);
  await expect(page).toHaveURL(/\/pages\/repairs$/);

  await email.fill('not an email');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(email).toHaveJSProperty('validity.typeMismatch', true);
});
