// @ts-check
import { formatMoney } from './money.js';

/**
 * Draws the bag section and the header's bag link for any bag, as the Section Rendering API would after a
 * cart change. The markup comes from the theme: the demo build renders every variant's bag line and the
 * section around it with the real Liquid, and this file only fills in what changes (positions, quantities,
 * prices and totals). A unit test renders the same bags with the Liquid and compares the two.
 */

/**
 * What the demo build renders for the bag section. Lines are by variant id; shells are by view.
 * @typedef {object} CartViewData
 * @property {string} sectionId - the bag section's id, e.g. template--cart__main
 * @property {string} moneyFormat
 * @property {number | null} freeShippingOverCents - null when the section has no free-shipping threshold
 * @property {{ free: string, atCheckout: string }} shipping
 * @property {number | null} allowanceCents - the staff member's allowance left, for the app's bag block
 * @property {Record<string, string>} lines - each variant's bag line (<li class="cart-line">)
 * @property {Record<string, { filled: string, empty: string }>} shells - the section with lines, and empty
 */

/** @typedef {import('./cart-store.js').CartJson} CartJson */
/** @typedef {import('./cart-store.js').LineItemJson} LineItemJson */

/**
 * @param {string} html
 * @returns {DocumentFragment}
 */
function fragment(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

/**
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {Element}
 */
function find(root, selector) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`The bag markup has no ${selector}`);
  return element;
}

/**
 * Sets the text of a row's value: the last element in it.
 * @param {Element} row
 * @param {string} text
 */
function setValue(row, text) {
  const value = row.lastElementChild;
  if (!value) throw new Error('A bag summary row has no value');
  value.textContent = text;
}

/**
 * @param {LineItemJson} item
 * @param {number} index - 1-based, as Liquid's line.index
 * @param {CartViewData} data
 * @returns {Element}
 */
function lineElement(item, index, data) {
  const html = data.lines[String(item.variant_id)];
  if (html === undefined) throw new Error(`No bag line for variant ${String(item.variant_id)}`);
  const line = find(fragment(html), '[data-line]');
  line.setAttribute('data-line', String(index));
  line.setAttribute('data-key', item.key);
  line.setAttribute('data-quantity', String(item.quantity));
  find(line, '.cart-line__price').textContent = formatMoney(item.final_line_price, data.moneyFormat);

  const quantityId = `Quantity-${data.sectionId}-${String(index)}`;
  const input = find(line, 'input[name="updates[]"]');
  input.id = quantityId;
  input.setAttribute('value', String(item.quantity));
  find(line, 'label[for]').setAttribute('for', quantityId);
  find(line, '[data-remove]').setAttribute('href', `/cart/change?line=${String(index)}&quantity=0`);
  find(line, '[data-line-error]').id = `LineError-${data.sectionId}-${String(index)}`;
  return line;
}

/**
 * The Staff Store app's block in the bag summary: what the allowance pays and what is left.
 * @param {ParentNode} section
 * @param {number} total
 * @param {CartViewData} data
 */
function fillAllowance(section, total, data) {
  const block = section.querySelector('.app-allowance--cart');
  if (!block || data.allowanceCents === null) return;
  const allowance = data.allowanceCents;
  const paid = Math.min(total, allowance);
  const money = (/** @type {number} */ cents) => formatMoney(cents, data.moneyFormat);
  setValue(find(block, '.app-allowance__row'), `−${money(paid)}`);
  find(block, '.app-allowance__bar').setAttribute('style', `--fill: ${String((paid * 100) / allowance)}%`);
  const text = find(block, '.app-allowance__text');
  const sentence = `${money(allowance - paid)} of your ${money(allowance)} left after this order.`;
  // Keeps the whitespace around the sentence, so the markup stays as the Liquid wrote it.
  text.textContent = (text.textContent ?? '').replace(/\S(?:[\s\S]*\S)?/, () => sentence);
}

/**
 * The bag section's HTML, wrapper included, for a bag and a view.
 * @param {CartJson} cart
 * @param {CartViewData} data
 * @param {string} view - "shopper" or "staff"
 * @returns {string}
 */
export function renderCartSection(cart, data, view) {
  const shell = data.shells[view];
  if (!shell) throw new Error(`No bag markup for the ${view} view`);
  if (cart.item_count === 0) return shell.empty;

  const root = fragment(shell.filled);
  const section = find(root, `#shopify-section-${data.sectionId}`);
  find(section, '.main-cart__lines').replaceChildren(
    ...cart.items.map((item, position) => lineElement(item, position + 1, data)),
  );

  const [subtotal, shipping] = section.querySelectorAll('.main-cart__row:not(.main-cart__row--total)');
  if (!subtotal || !shipping) throw new Error('The bag summary has no subtotal or shipping row');
  const money = (/** @type {number} */ cents) => formatMoney(cents, data.moneyFormat);
  setValue(subtotal, money(cart.items_subtotal_price));
  const free = data.freeShippingOverCents !== null && cart.total_price >= data.freeShippingOverCents;
  setValue(shipping, free ? data.shipping.free : data.shipping.atCheckout);
  fillAllowance(section, cart.total_price, data);
  setValue(find(section, '.main-cart__row--total'), money(cart.total_price));
  return section.outerHTML;
}

/**
 * The header's bag label for a count, from sections.header.bag in the theme's locale.
 * @typedef {{ zero?: string, one: string, other: string }} BagLabels
 */

/**
 * @param {number} count
 * @param {BagLabels} labels
 * @returns {string}
 */
export function bagLabel(count, labels) {
  const text = count === 0 && labels.zero !== undefined ? labels.zero : count === 1 ? labels.one : labels.other;
  return text.replace(/\{\{\s*count\s*\}\}/g, String(count));
}

/**
 * Gives the header's bag link ([data-cart-bag]) a new count, as sections/header.liquid draws it.
 * @param {Element} link
 * @param {number} count
 * @param {BagLabels} labels
 */
export function setBagCount(link, count, labels) {
  link.setAttribute('aria-label', bagLabel(count, labels));
  link.querySelector('[data-cart-count]')?.remove();
  if (count === 0) return;
  const bubble = link.ownerDocument.createElement('span');
  bubble.className = 'header__bag-count';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.setAttribute('data-cart-count', '');
  bubble.textContent = String(count);
  link.append(bubble);
}

/**
 * The section holding the bag link, with a new count, as the Section Rendering API would send it.
 * @param {Element} section - the header section on the page (id="shopify-section-<id>")
 * @param {number} count
 * @param {BagLabels} labels
 * @returns {string}
 */
export function headerSectionHtml(section, count, labels) {
  const copy = /** @type {Element} */ (section.cloneNode(true));
  const link = copy.querySelector('[data-cart-bag]');
  if (link) setBagCount(link, count, labels);
  return copy.outerHTML;
}
