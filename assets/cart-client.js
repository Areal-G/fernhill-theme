// @ts-check

/**
 * A small client for Shopify's Ajax Cart API (/cart/add.js and /cart/change.js). It asks for
 * section HTML in the same request (the Section Rendering API), turns every failure into a
 * CartError with a kind the caller can act on, and shares one request between identical calls
 * so a double click never adds an item twice.
 */

/**
 * rejected: the shop refused the change (422), and `message` is Shopify's own description, which is
 * written for shoppers. network: the request never reached the shop. server: any other failure.
 * @typedef {'rejected' | 'network' | 'server'} CartErrorKind
 */

export class CartError extends Error {
  /**
   * @param {CartErrorKind} kind
   * @param {string} message
   * @param {number | null} status
   */
  constructor(kind, message, status) {
    super(message);
    this.name = 'CartError';
    this.kind = kind;
    this.status = status;
  }
}

/**
 * @typedef {object} CartUpdate
 * @property {number | null} itemCount - the bag's new item count, when the response says it
 * @property {Record<string, string>} sections - section id to its new HTML, for the sections asked for
 */

/**
 * @typedef {object} CartRoutes
 * @property {string} cartAddUrl - routes.cart_add_url, e.g. /cart/add
 * @property {string} cartChangeUrl - routes.cart_change_url, e.g. /cart/change
 */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Keeps the sections that rendered. Shopify sends null for a section it could not render.
 * @param {unknown} value
 * @returns {Record<string, string>}
 */
function readSections(value) {
  if (!isRecord(value)) return {};
  /** @type {Record<string, string>} */
  const sections = {};
  for (const [id, html] of Object.entries(value)) {
    if (typeof html === 'string') sections[id] = html;
  }
  return sections;
}

/** @param {Response} response @returns {Promise<unknown>} */
async function readJson(response) {
  try {
    return /** @type {unknown} */ (await response.json());
  } catch {
    return null;
  }
}

/**
 * @param {Response} response
 * @returns {Promise<CartUpdate>}
 */
export async function parseCartResponse(response) {
  const body = await readJson(response);
  if (response.status === 422) {
    const description = isRecord(body) && typeof body.description === 'string' ? body.description.trim() : '';
    if (description) throw new CartError('rejected', description, 422);
  }
  if (!response.ok || !isRecord(body)) {
    throw new CartError('server', `The cart answered ${response.status}`, response.status);
  }
  return {
    itemCount: typeof body.item_count === 'number' ? body.item_count : null,
    sections: readSections(body.sections),
  };
}

/**
 * @param {CartRoutes} routes
 * @param {typeof fetch} [fetchImpl]
 */
export function createCartClient(routes, fetchImpl = (input, init) => fetch(input, init)) {
  /** @type {Map<string, Promise<CartUpdate>>} */
  const inFlight = new Map();

  /**
   * @param {string} url
   * @param {Record<string, unknown>} body
   * @returns {Promise<CartUpdate>}
   */
  function post(url, body) {
    const payload = JSON.stringify(body);
    const key = `${url} ${payload}`;
    const pending = inFlight.get(key);
    if (pending) return pending;

    const request = (async () => {
      /** @type {Response} */
      let response;
      try {
        response = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: payload,
        });
      } catch (error) {
        throw new CartError('network', error instanceof Error ? error.message : String(error), null);
      }
      return parseCartResponse(response);
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    return request;
  }

  /** @param {string[]} sections */
  function sectionFields(sections) {
    return sections.length > 0 ? { sections: sections.join(','), sections_url: window.location.pathname } : {};
  }

  return {
    /**
     * @param {{ id: number, quantity: number }} item
     * @param {string[]} [sections]
     */
    add(item, sections = []) {
      return post(`${routes.cartAddUrl}.js`, { items: [item], ...sectionFields(sections) });
    },

    /**
     * @param {{ line: number, quantity: number }} change - line is 1-based, as in Liquid's line.index
     * @param {string[]} [sections]
     */
    change(change, sections = []) {
      return post(`${routes.cartChangeUrl}.js`, { ...change, ...sectionFields(sections) });
    },
  };
}

/** @typedef {ReturnType<typeof createCartClient>} CartClient */
