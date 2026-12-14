import type { Locator, Page } from '@playwright/test';

// The header's toggles are <summary> elements. Browsers announce them as expandable buttons, but
// Playwright gives <summary> no ARIA role, so the tests find them by their label instead.

export function menuToggle(page: Page): Locator {
  return page.locator('summary[aria-label="Menu"]');
}

export function searchToggle(page: Page): Locator {
  return page.locator('summary[aria-label="Search"]');
}
