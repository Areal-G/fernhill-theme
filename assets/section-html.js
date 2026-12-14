// @ts-check

/**
 * Helpers for HTML that comes back from the Section Rendering API: find a section's id on the page,
 * and swap a fresh part of it in. Shared by the product form and the bag page.
 */

const SECTION_PREFIX = 'shopify-section-';

/**
 * The id Shopify uses for a section, read from its wrapper (id="shopify-section-<id>").
 * @param {Element | null} element - the wrapper or anything inside it
 * @returns {string | null}
 */
export function sectionIdOf(element) {
  const wrapper = element?.closest(`[id^="${SECTION_PREFIX}"]`);
  return wrapper ? wrapper.id.slice(SECTION_PREFIX.length) : null;
}

/** The header section's id, so a cart request can ask for its new bag count. */
export function headerSectionId() {
  return sectionIdOf(document.querySelector('.section-header'));
}

/**
 * @param {string} html
 * @returns {DocumentFragment}
 */
export function parseHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

/**
 * Replaces the first element matching `selector` on the page with its match in `html`.
 * @param {string} html
 * @param {string} selector
 * @returns {Element | null} the element now on the page, or null when either side lacks it
 */
export function replaceFromHtml(html, selector) {
  const current = document.querySelector(selector);
  const fresh = parseHtml(html).querySelector(selector);
  if (!current || !fresh) return null;
  current.replaceWith(fresh);
  return fresh;
}

/**
 * Puts the header's new bag link in place after a cart change.
 * @param {Record<string, string>} sections - from the cart response
 * @param {string | null} headerId
 * @returns {string | null} the link's new accessible name ("Bag, 3 items"), to announce
 */
export function refreshHeaderBag(sections, headerId) {
  const html = headerId ? sections[headerId] : undefined;
  if (html === undefined) return null;
  return replaceFromHtml(html, '.header__bag')?.getAttribute('aria-label') ?? null;
}
