import path from 'node:path';
import { test } from '@playwright/test';
import { mockStaffLimit } from '../e2e/helpers/cart.ts';

const OUTPUT_DIR = path.join(import.meta.dirname, '../../docs/img');
const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
] as const;

// The bag's error state (board S5) exists only after the shop refuses a change, so it has no route
// of its own: this asks for a fifth cap against the mocked staff limit and photographs the result.
for (const viewport of VIEWPORTS) {
  test(`bag with the staff limit error at ${viewport.label} size`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/_/cart-over-limit');
    await mockStaffLimit(page);
    await page.getByRole('button', { name: 'Increase quantity of Line cook cap' }).click();
    await page.getByText('One thing to change before checkout.').waitFor();
    await page.evaluate('document.fonts.ready.then(() => true)');
    await page.screenshot({
      path: path.join(OUTPUT_DIR, `cart-cap-error-${viewport.label}.png`),
      fullPage: true,
      animations: 'disabled',
      scale: 'css',
    });
  });
}
