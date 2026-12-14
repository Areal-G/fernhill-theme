// @ts-check
import { createCartApi, isCartEndpoint, readBody } from './cart-api.js';
import { createCartStore, itemCount, readStoredLines } from './cart-store.js';
import { headerSectionHtml, renderCartSection, setBagCount } from './cart-view.js';
import { SECTION_PARAM, findPage, pageFile } from './section-api.js';

/**
 * Puts the demo's bag behind the theme's own cart scripts. The theme calls fetch() for /cart/*.js and for
 * ?section_id= exactly as it does on Shopify; this wraps fetch so those calls are answered in the browser,
 * and lets every other request through. It also draws the stored bag into the page when it loads: the
 * header's count everywhere, and the bag section on the bag page.
 */

/**
 * The settings the demo build writes into each page (script#DemoConfig).
 * @typedef {object} DemoConfig
 * @property {string} view - "shopper" or "staff": who the page was rendered for
 * @property {string} cookie - the cookie that marks the staff view
 * @property {string} cartSectionId
 * @property {string} cartDataUrl
 * @property {string} pagesUrl
 * @property {import('./cart-store.js').StoredLine[]} seed - the bag a first visit starts with
 * @property {import('./cart-view.js').BagLabels} bagLabels
 */

/**
 * What the demo build writes to cartDataUrl.
 * @typedef {object} CartData
 * @property {string} currency
 * @property {import('./cart-store.js').StaffLimit} limit
 * @property {Record<string, import('./cart-store.js').CatalogVariant>} catalog
 * @property {import('./cart-view.js').CartViewData} view
 */

/** @typedef {import('./section-api.js').DemoPageEntry} DemoPageEntry */

/** @type {Pick<Storage, 'getItem' | 'setItem'>} */
const pageMemory = (() => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
})();

/**
 * localStorage, or a stand-in that lasts as long as the page when the browser refuses it.
 * @param {Window} win
 */
function bagStorage(win) {
  try {
    const storage = win.localStorage;
    storage.getItem('fernhill-demo:probe');
    return storage;
  } catch {
    return pageMemory;
  }
}

/**
 * @template T
 * @param {() => Promise<T>} load
 * @returns {() => Promise<T>}
 */
function once(load) {
  /** @type {Promise<T> | null} */
  let promise = null;
  return () => {
    promise ??= load().catch((error) => {
      promise = null;
      throw error;
    });
    return promise;
  };
}

/**
 * @param {Document} doc
 * @returns {DemoConfig}
 */
export function readConfig(doc) {
  const text = doc.getElementById('DemoConfig')?.textContent;
  if (!text) throw new Error('The page has no demo settings (script#DemoConfig)');
  return /** @type {DemoConfig} */ (JSON.parse(text));
}

/**
 * @param {Window} win
 * @param {DemoConfig} config
 */
export function startCartShim(win, config) {
  const doc = win.document;
  const storage = bagStorage(win);
  const nativeFetch = win.fetch.bind(win);

  /**
   * @param {string} url
   * @returns {Promise<unknown>}
   */
  const getJson = async (url) => {
    const response = await nativeFetch(url);
    if (!response.ok) throw new Error(`${url} answered ${String(response.status)}`);
    return /** @type {unknown} */ (await response.json());
  };
  const cartData = once(() => /** @type {Promise<CartData>} */ (getJson(config.cartDataUrl)));
  const pages = once(() => /** @type {Promise<DemoPageEntry[]>} */ (getJson(config.pagesUrl)));
  const store = once(async () => {
    const data = await cartData();
    return createCartStore({
      catalog: data.catalog,
      storage,
      seed: config.seed,
      currency: data.currency,
      limit: config.view === 'staff' ? data.limit : null,
    });
  });

  const headerSection = () => doc.querySelector('[data-cart-bag]')?.closest('[id^="shopify-section-"]') ?? null;

  /** @param {number} count */
  const showCount = (count) => {
    const link = doc.querySelector('[data-cart-bag]');
    if (link) setBagCount(link, count, config.bagLabels);
  };

  /**
   * A section from the page's pre-rendered files, for sections a cart change does not touch.
   * @param {string} id
   * @returns {Promise<string | null>}
   */
  const staticSection = async (id) => {
    const entry = findPage(await pages(), new URL(win.location.href), config.view);
    const file = entry?.sections[id];
    if (!file) return null;
    const response = await nativeFetch(file);
    return response.ok ? response.text() : null;
  };

  /**
   * @param {string[]} ids
   * @returns {Promise<Record<string, string | null>>}
   */
  const renderSections = async (ids) => {
    const [bag, data] = await Promise.all([store(), cartData()]);
    /** @type {Record<string, string | null>} */
    const sections = {};
    for (const id of ids) {
      const header = headerSection();
      if (header?.id === `shopify-section-${id}`) {
        sections[id] = headerSectionHtml(header, bag.itemCount, config.bagLabels);
      } else if (id === data.view.sectionId) {
        sections[id] = renderCartSection(bag.cart(), data.view, config.view);
      } else {
        sections[id] = await staticSection(id);
      }
    }
    return sections;
  };

  const cartApi = once(async () => createCartApi(await store(), renderSections));

  /**
   * ?section_id= on a page: the bag and the header are drawn from the stored bag, other sections come
   * from the page's files.
   * @param {URL} url
   * @returns {Promise<Response | null>}
   */
  const sectionResponse = async (url) => {
    const id = url.searchParams.get(SECTION_PARAM) ?? '';
    const html = (/** @type {string} */ text, status = 200) =>
      new Response(text, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    const samePage = url.pathname === win.location.pathname;
    if (samePage && (id === config.cartSectionId || headerSection()?.id === `shopify-section-${id}`)) {
      const drawn = (await renderSections([id]))[id];
      if (drawn) return html(drawn);
    }
    const entry = findPage(await pages(), url, config.view);
    if (!entry) return null;
    const file = pageFile(entry, url);
    if (!file) return html(`No section "${id}" on this page`, 404);
    const response = await nativeFetch(file);
    return html(await response.text(), response.status);
  };

  win.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), win.location.href);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (url.origin === win.location.origin) {
      if (isCartEndpoint(url.pathname)) {
        const request = input instanceof Request ? new Request(input, init) : new Request(url, init);
        const answer = await cartApi();
        return answer({ method, url, body: () => readBody(request) });
      }
      if (method === 'GET' && url.searchParams.has(SECTION_PARAM)) {
        const response = await sectionResponse(url);
        if (response) return response;
      }
    }
    return nativeFetch(input, init);
  };

  showCount(itemCount(readStoredLines(storage) ?? config.seed));
  const bagSection = doc.getElementById(`shopify-section-${config.cartSectionId}`);
  const ready = (async () => {
    if (!bagSection) return;
    const [bag, data] = await Promise.all([store(), cartData()]);
    const template = doc.createElement('template');
    template.innerHTML = renderCartSection(bag.cart(), data.view, config.view);
    const fresh = template.content.firstElementChild;
    if (fresh) bagSection.replaceChildren(...fresh.childNodes);
    showCount(bag.itemCount);
  })().finally(() => {
    doc.documentElement.removeAttribute('data-demo-pending');
  });

  return { ready, store };
}
