// @ts-check

/**
 * Shopify's Section Rendering API (?section_id=<id> on any page) for the static demo: picks the rendered
 * page for a URL the way the preview server does (tools/preview/serve.ts), then that page's section file.
 * A unit test runs both over the same URLs. The demo adds one rule: a page for the visitor's view (shopper
 * or staff) comes before one for the other view.
 */

export const SECTION_PARAM = 'section_id';
const NAMED_PREFIX = '/_/';

/**
 * @typedef {object} DemoPageEntry
 * @property {string} name
 * @property {string} path
 * @property {string} query - sorted, without section_id
 * @property {string} file - from the site root
 * @property {Record<string, string>} sections - section id to its file, from the site root
 * @property {string} [view] - "shopper" or "staff"
 */

/**
 * @template {DemoPageEntry} T
 * @param {T[]} pages
 * @param {URL} url
 * @param {string} [view] - leave out to ignore views, as the preview server does
 * @returns {T | undefined}
 */
export function findPage(pages, url, view) {
  if (url.pathname.startsWith(NAMED_PREFIX)) {
    return pages.find((entry) => entry.name === url.pathname.slice(NAMED_PREFIX.length));
  }
  const query = new URLSearchParams(url.search);
  query.delete(SECTION_PARAM);
  query.sort();
  const wanted = query.toString();
  const views = view === undefined ? [undefined] : [view, undefined];
  /** @param {(entry: T) => boolean} test */
  const first = (test) => {
    for (const choice of views) {
      const found = pages.find((entry) => (choice === undefined || entry.view === choice) && test(entry));
      if (found) return found;
    }
    return undefined;
  };
  return (
    first((entry) => entry.path === url.pathname && entry.query === wanted) ??
    first((entry) => entry.path === url.pathname)
  );
}

/**
 * The page's file, or with ?section_id= only that section's file; undefined when the page has no such section.
 * @param {DemoPageEntry} entry
 * @param {URL} url
 * @returns {string | undefined}
 */
export function pageFile(entry, url) {
  const sectionId = url.searchParams.get(SECTION_PARAM);
  return sectionId === null ? entry.file : entry.sections[sectionId];
}
