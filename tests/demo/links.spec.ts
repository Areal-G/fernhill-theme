import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_DIR, DEMO_FILES, type DemoPageEntry } from '../../tools/demo/build.ts';
import { parseRedirects, resolve, STAFF_COOKIE, type Resolution } from '../../tools/demo/redirects.ts';
import { expectNoAxeViolations } from '../e2e/helpers/axe.ts';
import { menuToggle } from '../e2e/helpers/header.ts';
import { viewAsStaff } from './helpers.ts';

// Reads the build the web server serves (npm run demo:build writes dist/ before the server starts).
const rules = parseRedirects(readFileSync(path.join(DEMO_DIR, '_redirects'), 'utf8'));
const pages = JSON.parse(readFileSync(path.join(DEMO_DIR, `${DEMO_FILES}pages.json`), 'utf8')) as DemoPageEntry[];
const isFile = (urlPath: string) => {
  const file = path.join(DEMO_DIR, urlPath);
  return existsSync(file) && statSync(file).isFile();
};

/** Follows _redirects the way Netlify would, through redirects too, to the file a visitor gets. */
function land(urlPath: string, cookies: string[]): Resolution {
  let result = resolve(rules, urlPath, cookies, isFile);
  for (let hops = 0; result.kind === 'redirect' && hops < 5; hops += 1) {
    result = resolve(rules, new URL(result.location, 'http://demo.local').pathname, cookies, isFile);
  }
  return result;
}

/** Every same-site URL a page points at: links, scripts, stylesheets, images and srcset candidates. */
function internalUrls(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/\s(?:href|src|action|poster)="([^"]*)"/g)) found.add(match[1] ?? '');
  for (const match of html.matchAll(/\ssrcset="([^"]*)"/g)) {
    for (const candidate of (match[1] ?? '').split(',')) found.add(candidate.trim().split(/\s+/)[0] ?? '');
  }
  return [...found]
    .map((url) => url.replaceAll('&amp;', '&'))
    .filter((url) => url.startsWith('/') && !url.startsWith('//'))
    .map((url) => decodeURIComponent(new URL(url, 'http://demo.local').pathname));
}

test.describe('every link in the build', () => {
  // The build is the same for every screen, so the files are read once, in the desktop run.
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'Read in the desktop run');

  test('leads to a page or file, for shoppers and for staff', () => {
    const broken: string[] = [];
    let checked = 0;
    for (const page of pages) {
      const html = readFileSync(path.join(DEMO_DIR, page.file), 'utf8');
      const cookies = page.view === 'staff' ? [STAFF_COOKIE] : [];
      for (const url of internalUrls(html)) {
        checked += 1;
        if (land(url, cookies).kind !== 'file') broken.push(`${page.name} (${page.view}): ${url}`);
      }
    }
    expect(broken).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  });

  test('gives every page an address that serves it', () => {
    for (const page of pages) {
      if (page.query !== '') continue;
      const result = land(page.path, page.view === 'staff' ? [STAFF_COOKIE] : []);
      expect(result.kind, page.path).toBe('file');
    }
  });

  test('sends an unknown address to the 404 page with a 404 status', () => {
    expect(resolve(rules, '/no-such-page', [], isFile)).toMatchObject({ kind: 'file', status: 404 });
  });
});

async function navigationLinks(page: Page): Promise<string[]> {
  const links = page.locator('header a[href^="/"], footer a[href^="/"], nav a[href^="/"]');
  const hrefs = await Promise.all((await links.all()).map((link) => link.getAttribute('href')));
  return [...new Set(hrefs.filter((href) => href !== null))];
}

for (const view of ['shopper', 'staff'] as const) {
  test(`every menu and footer link opens a page (${view})`, async ({ page, context, baseURL, isMobile }, testInfo) => {
    if (view === 'staff') await viewAsStaff(context, baseURL);
    await page.goto('/');
    if (testInfo.project.name === 'demo-phone' || isMobile) await menuToggle(page).click();
    const hrefs = await navigationLinks(page);
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) {
      const response = await page.request.get(href);
      expect(response.status(), href).toBe(200);
    }
  });
}

test('clicking through the menu opens the pages', async ({ page, isMobile }, testInfo) => {
  const phone = testInfo.project.name === 'demo-phone' || isMobile;
  await page.goto('/');
  if (phone) await menuToggle(page).click();
  const nav = page.getByRole('navigation', { name: phone ? 'Menu' : 'Main' });
  const first = nav.getByRole('link').first();
  const href = await first.getAttribute('href');
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href ?? ''}$`));
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});

test('the demo bar and its pages have no WCAG 2.2 AA violations', async ({ page, context, baseURL }) => {
  for (const url of ['/', '/cart', '/pages/trade-accounts']) {
    await page.goto(url);
    await expectNoAxeViolations(page);
  }
  await viewAsStaff(context, baseURL);
  for (const url of ['/', '/cart', '/account']) {
    await page.goto(url);
    await expectNoAxeViolations(page);
  }
});
