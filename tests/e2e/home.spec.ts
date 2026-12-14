import { expect, test, type Page } from '@playwright/test';

const isPhone = (width: number | undefined) => (width ?? 0) < 750;

/** The ink token (#1f2a22) as the browser reports a computed colour. */
const INK = 'rgb(31, 42, 34)';

function bestSellers(page: Page) {
  const tabs = page.getByRole('tablist', { name: 'Best sellers this month' });
  return {
    tabs,
    tab: (name: string) => tabs.getByRole('tab', { name, exact: true }),
    panel: page.getByRole('tabpanel'),
  };
}

test.describe('home hero', () => {
  test('shows the collage: three photos on desktop, the tall one alone on phones', async ({ page, viewport }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Made for long shifts and busy kitchens.');
    const main = page.locator('.hero__photo--main img');
    await expect(main).toBeVisible();
    // A photo that failed to load has no natural width.
    await expect(main).toHaveJSProperty('complete', true);
    await expect(main).not.toHaveJSProperty('naturalWidth', 0);
    const side = page.locator('.hero__photo--side img');
    if (isPhone(viewport?.width)) {
      await expect(side.first()).toBeHidden();
      await expect(page.locator('.hero__secondary')).toBeHidden();
    } else {
      await expect(side).toHaveCount(2);
      for (const image of await side.all()) await expect(image).toBeVisible();
    }
  });

  test('links to the workwear collection', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Shop workwear' })).toHaveAttribute('href', '/collections/workwear');
  });

  test('shows staff the team store card from the app', async ({ page }) => {
    await page.goto('/_/home-staff');
    await expect(page.locator('.hero__app')).toContainText('$177 left to spend');
    await expect(page.getByRole('region', { name: 'Staff allowance' })).toContainText('left of $650');
  });
});

test.describe('home sections', () => {
  test('links every category to its collection', async ({ page }) => {
    await page.goto('/');
    const list = page.getByRole('list', { name: 'Shop by category' });
    await expect(list.getByRole('link')).toHaveText([
      /Workwear\s*48 products/,
      /Kitchen\s*64 products/,
      /Coffee\s*18 products/,
      /Tools\s*37 products/,
    ]);
    await expect(list.getByRole('link', { name: /Coffee/ })).toHaveAttribute('href', '/collections/coffee');
  });

  test('links the team band to the team store page and staff sign-in', async ({ page, viewport }) => {
    await page.goto('/');
    const band = page.locator('.team-band');
    await expect(band.getByRole('link', { name: 'Set up a team store' })).toHaveAttribute('href', '/pages/for-teams');
    // Hidden links leave the accessibility tree, so the phone check finds this one by its address.
    const signIn = band.locator('a[href="/account/login"]');
    await expect(signIn).toHaveText('Sign in as staff');
    if (isPhone(viewport?.width)) await expect(signIn).toBeHidden();
    else await expect(signIn).toBeVisible();
  });

  test('renders the journal and opens a story from its card', async ({ page }) => {
    await page.goto('/');
    const journal = page.getByRole('list', { name: 'From the journal' });
    await expect(journal.getByRole('listitem')).toHaveCount(3);
    await journal.getByRole('link', { name: 'How to keep a carbon steel knife sharp for years' }).click();
    await expect(page).toHaveURL(/\/blogs\/journal\/keep-a-carbon-steel-knife-sharp$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'How to keep a carbon steel knife sharp for years',
    );
  });

  test('opens the whole journal from the heading link', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'All stories' }).click();
    await expect(page).toHaveURL(/\/blogs\/journal$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Journal');
    await expect(page.locator('.article-card')).toHaveCount(3);
  });
});

test.describe('best seller tabs', () => {
  test('switches the products when a tab is clicked', async ({ page }) => {
    await page.goto('/');
    const { tab, panel } = bestSellers(page);
    await expect(tab('All')).toHaveAttribute('aria-selected', 'true');
    await expect(panel).toHaveCount(1);
    await expect(panel.getByRole('heading', { level: 3 }).first()).toHaveText('Classic chef jacket');
    await tab('Coffee').click();
    await expect(tab('Coffee')).toHaveAttribute('aria-selected', 'true');
    await expect(tab('All')).toHaveAttribute('aria-selected', 'false');
    // The selected look comes from base.css's .pill[aria-selected='true'], shared with every pill.
    await expect(tab('Coffee')).toHaveCSS('background-color', INK);
    await expect(tab('All')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAccessibleName('Coffee');
    await expect(panel.getByRole('heading', { level: 3 }).first()).toHaveText('House espresso beans');
  });

  test('moves between tabs with the arrow keys, Home and End', async ({ page }) => {
    await page.goto('/');
    const { tab, panel } = bestSellers(page);
    await tab('All').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab('Workwear')).toBeFocused();
    await expect(panel).toHaveAccessibleName('Workwear');
    await page.keyboard.press('End');
    await expect(tab('Coffee')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tab('All')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(tab('Coffee')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(tab('All')).toBeFocused();
    await expect(panel).toHaveAccessibleName('All');
  });

  test('keeps only the selected tab in the Tab order', async ({ page }) => {
    await page.goto('/');
    const { tab } = bestSellers(page);
    await tab('Kitchen').click();
    await page.keyboard.press('Shift+Tab');
    await expect(tab('All')).not.toBeFocused();
    await tab('Kitchen').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveClass('product-card__link card-link');
  });
});

test.describe('best sellers without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the first collection and no tabs', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('tablist')).toBeHidden();
    const visible = page.locator('.featured-collection__panel:visible');
    await expect(visible).toHaveCount(1);
    await expect(visible.locator('.product-card')).toHaveCount(4);
    await expect(visible.getByRole('heading', { level: 3 }).first()).toHaveText('Classic chef jacket');
  });
});

test.describe('journal pages', () => {
  test('goes from a story back to the journal', async ({ page }) => {
    await page.goto('/blogs/journal/keep-a-carbon-steel-knife-sharp');
    await expect(page.locator('time')).toHaveAttribute('datetime', '2026-11-28');
    await page.getByRole('link', { name: 'Back to Journal' }).click();
    await expect(page).toHaveURL(/\/blogs\/journal$/);
  });

  test('lists the topics on the blog page', async ({ page }) => {
    await page.goto('/blogs/journal');
    const topics = page.getByRole('navigation', { name: 'Topics' });
    await expect(topics.getByRole('link')).toHaveText(['All', 'Care guide', 'Coffee', 'Fit guide']);
    await expect(topics.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
  });
});
