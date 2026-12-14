// @ts-check
import { CartError, createCartClient } from './cart-client.js';
import { QuantityInput } from './quantity-input.js';
import { headerSectionId, parseHtml, refreshHeaderBag } from './section-html.js';

/**
 * The bag page. Each quantity change or removal goes to /cart/change.js, which also returns the
 * section's new HTML (Section Rendering API), so totals and the app's allowance box stay right.
 * When the shop refuses a change (a 422, such as a staff limit), the line keeps its old quantity,
 * shows the shop's message, and checkout stays off with a reason until the line is fixed.
 * Without JavaScript the form posts to /cart with an Update button.
 */

/**
 * @typedef {object} LineError
 * @property {string} message
 * @property {boolean} blocksCheckout - true for refusals; a dropped connection does not block checkout
 */

/** Line errors by line key. Kept outside the element because a redraw replaces the element. */
export const lineErrors = /** @type {Map<string, LineError>} */ (new Map());

/** Changes run one after another, so the last one the shopper made is the one that sticks. */
let queue = Promise.resolve();

/**
 * @param {CartError} error
 * @param {DOMStringMap} labels
 * @returns {LineError}
 */
export function lineErrorFor(error, labels) {
  switch (error.kind) {
    case 'rejected':
      return { message: error.message, blocksCheckout: true };
    case 'network':
      return { message: labels.errorNetwork ?? '', blocksCheckout: false };
    case 'server':
      return { message: labels.errorServer ?? '', blocksCheckout: false };
    default: {
      /** @type {never} */
      const unknown = error.kind;
      throw new Error(`Unknown cart error kind: ${String(unknown)}`);
    }
  }
}

export class CartItems extends HTMLElement {
  /** @type {ReturnType<typeof createCartClient> | null} */
  cart = null;

  connectedCallback() {
    this.cart = createCartClient({
      cartAddUrl: this.dataset.cartAddUrl ?? '/cart/add',
      cartChangeUrl: this.dataset.cartChangeUrl ?? '/cart/change',
    });
    this.addEventListener('change', this.onChange);
    this.addEventListener('click', this.onClick);
    this.addEventListener('submit', this.onSubmit);
    this.forgetMissingLines();
    this.showErrors();
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
    this.removeEventListener('click', this.onClick);
    this.removeEventListener('submit', this.onSubmit);
  }

  /** @returns {HTMLElement[]} */
  get lines() {
    return [...this.querySelectorAll('[data-line]')].filter((line) => line instanceof HTMLElement);
  }

  /** @param {Event} event */
  onChange = (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== 'updates[]') return;
    const line = input.closest('[data-line]');
    if (line instanceof HTMLElement) this.enqueue(line.dataset.key ?? '', Number(input.value));
  };

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const remove = event.target instanceof Element ? event.target.closest('[data-remove]') : null;
    const line = remove?.closest('[data-line]');
    if (!(line instanceof HTMLElement)) return;
    event.preventDefault();
    this.enqueue(line.dataset.key ?? '', 0);
  };

  /** @param {SubmitEvent} event */
  onSubmit = (event) => {
    const checkout = event.submitter instanceof HTMLButtonElement && event.submitter.name === 'checkout';
    // Quantities save as they change, so only checkout may leave the page, and only without errors.
    if (!checkout || this.blockingCount() > 0) event.preventDefault();
  };

  /**
   * @param {string} key - the line's key, which survives redraws while its position may not
   * @param {number} quantity
   */
  enqueue(key, quantity) {
    const sectionId = this.dataset.sectionId ?? '';
    const cart = this.cart;
    if (!cart) return;
    queue = queue.then(() => update(cart, sectionId, key, quantity));
  }

  /**
   * @param {string} key
   * @returns {HTMLElement | undefined}
   */
  lineByKey(key) {
    return this.lines.find((line) => line.dataset.key === key);
  }

  /** Drops errors for lines that are no longer in the bag. */
  forgetMissingLines() {
    const keys = new Set(this.lines.map((line) => line.dataset.key));
    for (const key of lineErrors.keys()) if (!keys.has(key)) lineErrors.delete(key);
  }

  blockingCount() {
    return [...lineErrors.values()].filter((error) => error.blocksCheckout).length;
  }

  /** Puts every known line error on the page, with the banner and the checkout state. */
  showErrors() {
    /** @type {string[]} */
    const reasons = [];
    for (const line of this.lines) {
      const error = lineErrors.get(line.dataset.key ?? '');
      const slot = line.querySelector('[data-line-error]');
      const input = line.querySelector('input[name="updates[]"]');
      if (!(slot instanceof HTMLElement) || !(input instanceof HTMLInputElement)) continue;
      const text = slot.querySelector('[data-line-error-text]');
      if (text) text.textContent = error?.message ?? '';
      slot.hidden = !error;
      input.toggleAttribute('aria-invalid', Boolean(error?.blocksCheckout));
      if (error) input.setAttribute('aria-describedby', slot.id);
      else input.removeAttribute('aria-describedby');
      if (error?.blocksCheckout) reasons.push(line.dataset.reason ?? '');
    }

    const banner = this.querySelector('[data-cart-banner]');
    const title = this.querySelector('[data-cart-banner-title]');
    if (banner instanceof HTMLElement && title) {
      banner.hidden = reasons.length === 0;
      title.textContent = (reasons.length > 1 ? this.dataset.bannerMany : this.dataset.bannerOne) ?? '';
    }

    const checkout = this.querySelector('[data-checkout]');
    const reason = this.querySelector('[data-checkout-reason]');
    if (checkout && reason instanceof HTMLElement) {
      const blocked = reasons.length > 0;
      // aria-disabled rather than disabled, so the button stays focusable and its reason is read out.
      checkout.setAttribute('aria-disabled', String(blocked));
      reason.textContent = (reasons.length > 1 ? this.dataset.reasonMany : reasons[0]) ?? '';
      reason.hidden = !blocked;
      if (blocked) checkout.setAttribute('aria-describedby', reason.id);
      else checkout.removeAttribute('aria-describedby');
    }
  }

  /** @returns {{ key: string, selector: string } | null} the focused control, to find again after a redraw */
  focusedControl() {
    const active = document.activeElement;
    const line = active?.closest('[data-line]');
    if (!(active instanceof HTMLElement) || !(line instanceof HTMLElement) || !this.contains(active)) return null;
    const name = active.getAttribute('name');
    const selector = active.matches('[data-remove]') ? '[data-remove]' : name ? `[name="${name}"]` : '';
    return selector ? { key: line.dataset.key ?? '', selector } : null;
  }
}

/** @param {string} sectionId */
function sectionRoot(sectionId) {
  return document.getElementById(`shopify-section-${sectionId}`);
}

/**
 * The bag element on the page now; a redraw replaces the one that queued the change.
 * @param {string} sectionId
 * @returns {CartItems | null}
 */
function currentCartItems(sectionId) {
  const element = sectionRoot(sectionId)?.querySelector('cart-items');
  return element instanceof CartItems ? element : null;
}

/**
 * @param {ReturnType<typeof createCartClient>} cart
 * @param {string} sectionId
 * @param {string} key
 * @param {number} quantity
 */
async function update(cart, sectionId, key, quantity) {
  const items = currentCartItems(sectionId);
  const line = items?.lineByKey(key);
  if (!items || !line || !Number.isInteger(quantity) || quantity < 0) return;
  const previous = Number(line.dataset.quantity);
  const headerId = headerSectionId();
  line.setAttribute('aria-busy', 'true');
  try {
    const { sections } = await cart.change(
      { line: Number(line.dataset.line), quantity },
      [sectionId, headerId].filter((id) => id !== null),
    );
    lineErrors.delete(key);
    const bagLabel = refreshHeaderBag(sections, headerId);
    const html = sections[sectionId];
    if (html === undefined) {
      // The change is saved but Shopify sent no new markup to show it; a reload shows the bag as it is.
      window.location.reload();
      return;
    }
    const focus = items.focusedControl();
    redraw(sectionId, html);
    restoreFocus(focus, sectionId);
    announce(sectionId, [items.dataset.labelUpdated ?? '', bagLabel ?? ''].filter(Boolean).join(' '));
  } catch (error) {
    if (!(error instanceof CartError)) throw error;
    const lineError = lineErrorFor(error, items.dataset);
    lineErrors.set(key, lineError);
    const stepper = line.querySelector('quantity-input');
    if (stepper instanceof QuantityInput) stepper.setValue(previous);
    line.setAttribute('aria-busy', 'false');
    items.showErrors();
    announce(sectionId, lineError.message);
  }
}

/**
 * @param {string} sectionId
 * @param {string} html - the section's markup from the Section Rendering API
 */
function redraw(sectionId, html) {
  const fresh = parseHtml(html).getElementById(`shopify-section-${sectionId}`);
  if (fresh) sectionRoot(sectionId)?.replaceChildren(...fresh.childNodes);
}

/**
 * @param {{ key: string, selector: string } | null} focus
 * @param {string} sectionId
 */
function restoreFocus(focus, sectionId) {
  const section = sectionRoot(sectionId);
  if (!focus || !section) return;
  const line = [...section.querySelectorAll('[data-line]')].find(
    (element) => element instanceof HTMLElement && element.dataset.key === focus.key,
  );
  const target = line?.querySelector(focus.selector) ?? section.querySelector('h1');
  if (target instanceof HTMLElement) target.focus();
}

/**
 * @param {string} sectionId
 * @param {string} message
 */
function announce(sectionId, message) {
  const status = sectionRoot(sectionId)?.querySelector('[data-cart-status]');
  if (status) status.textContent = message;
}

if (!customElements.get('cart-items')) customElements.define('cart-items', CartItems);
