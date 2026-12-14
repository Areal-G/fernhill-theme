import type { Page, Route } from '@playwright/test';

export const CART_SECTION_ID = 'template--cart__main';
export const CAP_MESSAGE = 'You can buy up to 3 with your staff account. Lower this to 3.';

// The test code is typed for Node and has no DOM types, so markup is read as text and changed here.

/**
 * The header section with a new bag count, as the Section Rendering API would send it after a
 * change. Built from the header on the page, so it follows the header's markup.
 */
export async function headerWithCount(page: Page, count: number): Promise<{ id: string; html: string }> {
  const header = page.locator('.section-header').first();
  const id = (await header.getAttribute('id'))?.replace('shopify-section-', '');
  if (!id) throw new Error('The header has no section id');
  const inner = (await header.innerHTML())
    .replace(/Bag, \d+ items?/, `Bag, ${String(count)} items`)
    .replace(/(class="header__bag-count"[^>]*>)\d+</, `$1${String(count)}<`);
  return { id, html: `<div id="shopify-section-${id}" class="shopify-section section-header">${inner}</div>` };
}

/** A section of another preview page, as the Section Rendering API would send it. */
export async function sectionFrom(page: Page, routeName: string, sectionId: string): Promise<string> {
  const html = await (await page.request.get(`/_/${routeName}`)).text();
  const start = html.indexOf(`<section id="shopify-section-${sectionId}"`);
  const end = html.indexOf('</section>', start);
  if (start === -1 || end === -1) throw new Error(`No section ${sectionId} on /_/${routeName}`);
  return html.slice(start, end + '</section>'.length);
}

/** The JSON body the page sent with an Ajax Cart API request. */
export function sentJson(route: Route): Record<string, unknown> {
  const body: unknown = route.request().postDataJSON();
  if (typeof body !== 'object' || body === null) throw new Error('No JSON body');
  return { ...body };
}

export function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

/**
 * Answers /cart/change.js like the shop with the Staff Store limit: more than 3 caps is refused
 * with a 422, and 3 is accepted with the bag and header sections from the "cart" page.
 */
export async function mockStaffLimit(page: Page): Promise<Record<string, unknown>[]> {
  const sent: Record<string, unknown>[] = [];
  const bag = await sectionFrom(page, 'cart', CART_SECTION_ID);
  const header = await headerWithCount(page, 4);
  await page.route('**/cart/change.js', async (route) => {
    const body = sentJson(route);
    sent.push(body);
    if (body.line === 1 && typeof body.quantity === 'number' && body.quantity > 3) {
      await json(route, 422, { status: 422, message: 'Cart Error', description: CAP_MESSAGE });
      return;
    }
    await json(route, 200, { item_count: 4, sections: { [CART_SECTION_ID]: bag, [header.id]: header.html } });
  });
  return sent;
}
