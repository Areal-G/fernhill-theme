// @ts-check

/**
 * The demo's bag, kept in the browser's localStorage. It answers like Shopify's Ajax Cart API: the same cart
 * and line item JSON, new lines first, quantity 0 removes a line, and refusals carry Shopify's status and
 * error body. For signed-in staff it also applies the Staff Store app's per-item limit, which in a real shop
 * reaches the theme as the same 422 errors.
 */

export const STORAGE_KEY = 'fernhill-demo:cart';
const STORAGE_VERSION = 1;

/**
 * @typedef {object} CatalogImage
 * @property {string} url
 * @property {number} width
 * @property {number} height
 * @property {string} alt
 */

/**
 * One variant the demo can sell, with what a line item needs to know about it.
 * @typedef {object} CatalogVariant
 * @property {number} id
 * @property {number} product_id
 * @property {string} handle
 * @property {string} title - the line's title: "Product - Variant", or the product's when it has one variant
 * @property {string} product_title
 * @property {string} product_type
 * @property {string} vendor
 * @property {string | null} variant_title
 * @property {string[]} variant_options
 * @property {{ name: string, value: string }[]} options_with_values
 * @property {boolean} product_has_only_default_variant
 * @property {number} price
 * @property {boolean} available
 * @property {string} sku
 * @property {string} url
 * @property {CatalogImage | null} image
 */

/** @typedef {{ variant_id: number, quantity: number }} StoredLine */

/**
 * The Staff Store app's limit. Messages use {{ limit }} for the number.
 * @typedef {object} StaffLimit
 * @property {number} perItem
 * @property {string} add - refusal when adding would go over the limit
 * @property {string} change - refusal when a line is set above the limit
 */

/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} CartStorage */

/**
 * A line item as /cart.js sends it; the fields the demo reads are typed.
 * @typedef {Record<string, unknown> & { variant_id: number, key: string, quantity: number, final_line_price: number }} LineItemJson
 */

/**
 * The cart as /cart.js sends it.
 * @typedef {Record<string, unknown> & {
 *   item_count: number, total_price: number, items_subtotal_price: number, items: LineItemJson[]
 * }} CartJson
 */

/**
 * A request the cart refused, with the status and body Shopify sends for it.
 */
export class CartFailure extends Error {
  /**
   * @param {number} status
   * @param {Record<string, unknown>} body
   */
  constructor(status, body) {
    super(typeof body.description === 'string' ? body.description : `Cart error ${String(status)}`);
    this.name = 'CartFailure';
    this.status = status;
    this.body = body;
  }
}

/** @param {string} description */
function cartError(description) {
  return new CartFailure(422, { status: 422, message: 'Cart Error', description });
}

function badRequest() {
  const message = 'no valid id or line parameter';
  return new CartFailure(400, { status: 'bad_request', message, description: message });
}

function variantMissing() {
  return new CartFailure(404, { status: 404, message: 'Cart Error', description: 'Cannot find variant' });
}

/**
 * Shopify line keys are "<variant id>:<32 hex digits>". The demo's come from the variant id, so a variant
 * keeps its key across visits.
 * @param {number} variantId
 * @returns {string}
 */
export function lineKey(variantId) {
  let hex = '';
  for (let round = 0; round < 4; round += 1) {
    let hash = 0x811c9dc5 ^ round;
    for (const char of `fernhill-demo:${String(variantId)}`) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 0x01000193);
    }
    hex += (hash >>> 0).toString(16).padStart(8, '0');
  }
  return `${String(variantId)}:${hex}`;
}

/** @param {unknown} value @returns {value is number} */
function isWholeNumber(value) {
  return typeof value === 'number' && Number.isInteger(value);
}

/**
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function quantityOf(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const quantity = typeof value === 'string' ? Number(value) : value;
  if (!isWholeNumber(quantity) || quantity < 0) throw badRequest();
  return quantity;
}

/**
 * The stored lines, or null when this browser has none yet (or they cannot be read).
 * @param {CartStorage} storage
 * @returns {StoredLine[] | null}
 */
export function readStoredLines(storage) {
  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const parsed = /** @type {unknown} */ (JSON.parse(raw));
    if (typeof parsed !== 'object' || parsed === null || !('version' in parsed) || !('lines' in parsed)) return null;
    if (parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.lines)) return null;
    return parsed.lines
      .filter(
        (line) =>
          typeof line === 'object' &&
          line !== null &&
          isWholeNumber(line.variant_id) &&
          isWholeNumber(line.quantity) &&
          line.quantity > 0,
      )
      .map((line) => ({ variant_id: Number(line.variant_id), quantity: Number(line.quantity) }));
  } catch {
    return null;
  }
}

/**
 * @param {StoredLine[]} lines
 * @returns {number}
 */
export function itemCount(lines) {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

/**
 * @typedef {object} CartStoreOptions
 * @property {Record<string, CatalogVariant>} catalog - variants by id
 * @property {CartStorage} storage
 * @property {StoredLine[]} seed - the bag a first visit starts with
 * @property {string} currency
 * @property {StaffLimit | null} limit - only for signed-in staff
 */

/** @param {CartStoreOptions} options */
export function createCartStore({ catalog, storage, seed, currency, limit }) {
  /** @param {number} id */
  const variantOf = (id) => catalog[String(id)];

  /** @type {StoredLine[]} */
  let lines = (readStoredLines(storage) ?? seed).filter((line) => variantOf(line.variant_id) !== undefined);

  function save() {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, lines }));
    } catch {
      // Private windows may refuse storage; the bag then lasts as long as the page.
    }
  }

  /**
   * @param {number} quantity
   * @param {'add' | 'change'} kind
   */
  function checkLimit(quantity, kind) {
    if (limit && quantity > limit.perItem) {
      throw cartError(limit[kind].replace(/\{\{\s*limit\s*\}\}/g, String(limit.perItem)));
    }
  }

  /**
   * @param {StoredLine} line
   * @returns {LineItemJson}
   */
  function lineJson(line) {
    const variant = variantOf(line.variant_id);
    if (!variant) throw variantMissing();
    const linePrice = variant.price * line.quantity;
    return {
      id: variant.id,
      properties: {},
      quantity: line.quantity,
      variant_id: variant.id,
      key: lineKey(variant.id),
      title: variant.title,
      price: variant.price,
      original_price: variant.price,
      discounted_price: variant.price,
      line_price: linePrice,
      original_line_price: linePrice,
      total_discount: 0,
      discounts: [],
      sku: variant.sku,
      grams: 0,
      vendor: variant.vendor,
      taxable: true,
      product_id: variant.product_id,
      product_has_only_default_variant: variant.product_has_only_default_variant,
      gift_card: false,
      final_price: variant.price,
      final_line_price: linePrice,
      url: variant.url,
      featured_image: variant.image
        ? {
            aspect_ratio: Math.round((variant.image.width / variant.image.height) * 1000) / 1000,
            alt: variant.image.alt,
            height: variant.image.height,
            url: variant.image.url,
            width: variant.image.width,
          }
        : null,
      image: variant.image?.url ?? null,
      handle: variant.handle,
      requires_shipping: true,
      product_type: variant.product_type,
      product_title: variant.product_title,
      variant_title: variant.variant_title,
      variant_options: variant.variant_options,
      options_with_values: variant.options_with_values,
      line_level_discount_allocations: [],
      line_level_total_discount: 0,
      has_components: false,
    };
  }

  /** @returns {CartJson} */
  function cartJson() {
    const items = lines.map(lineJson);
    const total = items.reduce((sum, item) => sum + item.final_line_price, 0);
    return {
      token: 'fernhill-demo',
      note: '',
      attributes: {},
      original_total_price: total,
      total_price: total,
      total_discount: 0,
      total_weight: 0,
      item_count: itemCount(lines),
      items,
      requires_shipping: items.length > 0,
      currency,
      items_subtotal_price: total,
      cart_level_discount_applications: [],
    };
  }

  /**
   * A line by its 1-based position, its key or its variant id, as /cart/change.js takes it.
   * @param {{ line?: unknown, id?: unknown }} target
   * @returns {number} the line's index in `lines`
   */
  function findLine({ line, id }) {
    if (line !== undefined && line !== null && line !== '') {
      const position = Number(line);
      if (!isWholeNumber(position) || position < 1 || position > lines.length) throw badRequest();
      return position - 1;
    }
    const wanted = String(id ?? '');
    const index = lines.findIndex(
      (entry) => lineKey(entry.variant_id) === wanted || String(entry.variant_id) === wanted,
    );
    if (index === -1) throw badRequest();
    return index;
  }

  return {
    /** @returns {StoredLine[]} */
    get lines() {
      return lines.map((line) => ({ ...line }));
    },

    get itemCount() {
      return itemCount(lines);
    },

    cart: cartJson,

    /**
     * /cart/add.js. Adding a variant already in the bag raises its quantity; a new one goes first.
     * All items are checked before any is added, so a refusal leaves the bag as it was.
     * @param {{ id: unknown, quantity?: unknown }[]} items
     * @returns {LineItemJson[]} the lines that were added or raised
     */
    add(items) {
      if (items.length === 0) throw badRequest();
      /** @type {StoredLine[]} */
      const next = lines.map((line) => ({ ...line }));
      /** @type {number[]} */
      const touched = [];
      for (const item of items) {
        const id = Number(item.id);
        const variant = isWholeNumber(id) ? variantOf(id) : undefined;
        if (!variant) throw variantMissing();
        const quantity = quantityOf(item.quantity, 1);
        if (quantity === 0) continue;
        if (!variant.available) throw cartError(`The product '${variant.title}' is already sold out.`);
        const existing = next.find((line) => line.variant_id === id);
        checkLimit((existing?.quantity ?? 0) + quantity, 'add');
        if (existing) existing.quantity += quantity;
        else next.unshift({ variant_id: id, quantity });
        if (!touched.includes(id)) touched.push(id);
      }
      lines = next;
      save();
      return touched.map((id) => lineJson(/** @type {StoredLine} */ (lines.find((line) => line.variant_id === id))));
    },

    /**
     * /cart/change.js: sets one line's quantity; 0 removes it.
     * @param {{ line?: unknown, id?: unknown, quantity?: unknown }} change
     */
    change(change) {
      const index = findLine(change);
      const quantity = quantityOf(change.quantity, NaN);
      if (Number.isNaN(quantity)) throw badRequest();
      if (quantity > 0) checkLimit(quantity, 'change');
      lines =
        quantity === 0
          ? lines.filter((_, at) => at !== index)
          : lines.map((line, at) => (at === index ? { ...line, quantity } : line));
      save();
      return cartJson();
    },

    /**
     * /cart/update.js: sets quantities by line key or variant id ({ key: quantity }), or by position
     * ([quantity, ...]). A variant that is not in the bag yet is added.
     * @param {Record<string, unknown> | unknown[]} updates
     */
    update(updates) {
      /** @type {[number, number][]} variant id and new quantity */
      const changes = Array.isArray(updates)
        ? updates.map((value, index) => {
            const line = lines[index];
            if (!line) throw badRequest();
            return [line.variant_id, quantityOf(value, line.quantity)];
          })
        : Object.entries(updates).map(([target, value]) => {
            const id = Number(target.split(':')[0]);
            if (!isWholeNumber(id) || !variantOf(id)) throw variantMissing();
            return [id, quantityOf(value, 0)];
          });
      for (const [id, quantity] of changes) {
        const variant = /** @type {CatalogVariant} */ (variantOf(id));
        if (quantity > 0 && !lines.some((line) => line.variant_id === id) && !variant.available) {
          throw cartError(`The product '${variant.title}' is already sold out.`);
        }
        if (quantity > 0) checkLimit(quantity, 'change');
      }
      let next = lines.map((line) => ({ ...line }));
      for (const [id, quantity] of changes) {
        const existing = next.find((line) => line.variant_id === id);
        if (existing) existing.quantity = quantity;
        else if (quantity > 0) next.push({ variant_id: id, quantity });
      }
      next = next.filter((line) => line.quantity > 0);
      lines = next;
      save();
      return cartJson();
    },

    /** /cart/clear.js */
    clear() {
      lines = [];
      save();
      return cartJson();
    },
  };
}

/** @typedef {ReturnType<typeof createCartStore>} CartStore */
