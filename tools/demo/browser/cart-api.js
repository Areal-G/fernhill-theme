// @ts-check
import { CartFailure } from './cart-store.js';

/**
 * Answers Shopify's Ajax Cart API endpoints from the demo's bag: GET /cart.js, and POST /cart/add.js,
 * /cart/change.js, /cart/update.js and /cart/clear.js with a JSON or form body. Like Shopify, a request
 * with `sections` gets those sections' new HTML in the same answer (null for a section it cannot draw).
 */

/** @typedef {import('./cart-store.js').CartStore} CartStore */

/**
 * @callback RenderSections
 * @param {string[]} ids
 * @returns {Promise<Record<string, string | null>>}
 */

/**
 * @typedef {object} CartRequest
 * @property {string} method
 * @property {URL} url
 * @property {() => Promise<Record<string, unknown>>} body - the parsed JSON or form fields
 */

const ENDPOINTS = new Set([
  '/cart.js',
  '/cart.json',
  '/cart/add.js',
  '/cart/change.js',
  '/cart/update.js',
  '/cart/clear.js',
]);

/** @param {string} pathname */
export function isCartEndpoint(pathname) {
  return ENDPOINTS.has(pathname);
}

/**
 * @param {number} status
 * @param {unknown} body
 */
function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/**
 * Form fields as Shopify reads them: `items[0][id]`, `updates[key]` and `updates[]` become nested values.
 * @param {FormData | URLSearchParams} form
 * @returns {Record<string, unknown>}
 */
export function formFields(form) {
  /** @type {Record<string, unknown>} */
  const fields = {};
  for (const [name, value] of form.entries()) {
    if (typeof value !== 'string') continue;
    const match = /^(\w+)\[([^\]]*)\](?:\[(\w+)\])?$/.exec(name);
    if (!match) {
      fields[name] = value;
      continue;
    }
    const [, group = '', key = '', field] = match;
    if (key === '') {
      const list = Array.isArray(fields[group]) ? /** @type {unknown[]} */ (fields[group]) : [];
      list.push(value);
      fields[group] = list;
    } else if (field === undefined) {
      const map = /** @type {Record<string, unknown>} */ (fields[group] ?? {});
      map[key] = value;
      fields[group] = map;
    } else {
      const list = /** @type {Record<string, unknown>[]} */ (Array.isArray(fields[group]) ? fields[group] : []);
      const index = Number(key);
      list[index] = { ...list[index], [field]: value };
      fields[group] = list;
    }
  }
  return fields;
}

/**
 * Reads a request body the way Shopify accepts it.
 * @param {Request} request
 * @returns {Promise<Record<string, unknown>>}
 */
export async function readBody(request) {
  const type = request.headers.get('Content-Type') ?? '';
  if (type.includes('application/json')) {
    const text = await request.text();
    if (text.trim() === '') return {};
    const parsed = /** @type {unknown} */ (JSON.parse(text));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? { ...parsed } : {};
  }
  if (type.includes('form')) return formFields(await request.formData());
  const text = await request.text();
  return text ? formFields(new URLSearchParams(text)) : {};
}

/**
 * @param {unknown} value - "a,b" or ["a", "b"]
 * @returns {string[]}
 */
function sectionIds(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return list.map((id) => String(id).trim()).filter(Boolean);
}

/**
 * @param {Record<string, unknown>} body
 * @returns {{ id: unknown, quantity?: unknown }[]}
 */
function addItems(body) {
  if (Array.isArray(body.items)) {
    return body.items.filter((item) => typeof item === 'object' && item !== null);
  }
  return [{ id: body.id, quantity: body.quantity }];
}

/**
 * @param {CartStore} store
 * @param {RenderSections} renderSections
 * @returns {(request: CartRequest) => Promise<Response>}
 */
export function createCartApi(store, renderSections) {
  return async ({ method, url, body: readRequestBody }) => {
    const path = url.pathname;
    try {
      if (path === '/cart.js' || path === '/cart.json') {
        if (method !== 'GET' && method !== 'HEAD') return json(405, { status: 405, message: 'Method not allowed' });
        return json(200, store.cart());
      }
      if (method !== 'POST') return json(405, { status: 405, message: 'Method not allowed' });

      let body;
      try {
        body = await readRequestBody();
      } catch {
        return json(400, { status: 'bad_request', message: 'Parameter Missing or Invalid', description: '' });
      }
      /** @type {Record<string, unknown>} */
      let result;
      switch (path) {
        case '/cart/add.js': {
          const added = store.add(addItems(body));
          result = Array.isArray(body.items) ? { items: added } : { ...added[0] };
          break;
        }
        case '/cart/change.js':
          result = store.change({ line: body.line, id: body.id, quantity: body.quantity });
          break;
        case '/cart/update.js': {
          const updates = body.updates;
          result =
            Array.isArray(updates) || (typeof updates === 'object' && updates !== null)
              ? store.update(/** @type {Record<string, unknown> | unknown[]} */ (updates))
              : store.cart();
          break;
        }
        case '/cart/clear.js':
          result = store.clear();
          break;
        default:
          return json(404, { status: 404, message: 'Not Found' });
      }
      const ids = sectionIds(body.sections);
      if (ids.length > 0) result.sections = await renderSections(ids);
      return json(200, result);
    } catch (error) {
      if (error instanceof CartFailure) return json(error.status, error.body);
      throw error;
    }
  };
}
