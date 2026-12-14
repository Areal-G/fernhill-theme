// @ts-check
import { CartError, createCartClient } from './cart-client.js';
import { headerSectionId, refreshHeaderBag } from './section-html.js';

/**
 * Sends the product form to /cart/add.js instead of leaving the page. While the request runs the
 * add buttons show a busy state; afterwards the header's bag count is redrawn from the Section
 * Rendering API and a polite live region says what happened. A refusal from the shop (a 422, such
 * as a staff limit) shows its own description next to the button. Without JavaScript the form
 * posts to /cart/add as usual.
 */

/**
 * @param {CartError} error
 * @param {DOMStringMap} labels
 * @returns {string}
 */
export function errorMessage(error, labels) {
  switch (error.kind) {
    case 'rejected':
      return error.message;
    case 'network':
      return labels.errorNetwork ?? '';
    case 'server':
      return labels.errorServer ?? '';
    default: {
      /** @type {never} */
      const unknown = error.kind;
      throw new Error(`Unknown cart error kind: ${String(unknown)}`);
    }
  }
}

export class ProductForm extends HTMLElement {
  /** @type {HTMLFormElement | null} */
  form = null;

  /** @type {ReturnType<typeof createCartClient> | null} */
  cart = null;

  connectedCallback() {
    this.form = this.querySelector('form');
    this.cart = createCartClient({
      cartAddUrl: this.dataset.cartAddUrl ?? '/cart/add',
      cartChangeUrl: this.dataset.cartChangeUrl ?? '/cart/change',
    });
    this.form?.addEventListener('submit', this.onSubmit);
    this.root.addEventListener('variant:change', this.onVariantChange);
  }

  disconnectedCallback() {
    this.form?.removeEventListener('submit', this.onSubmit);
    this.root.removeEventListener('variant:change', this.onVariantChange);
  }

  /**
   * The section, which also holds the phone's sticky bar with its own add button.
   * @returns {Element}
   */
  get root() {
    return this.closest('[data-product]') ?? this;
  }

  /** @returns {HTMLButtonElement[]} */
  get buttons() {
    return [...this.root.querySelectorAll('[data-add-button]')].filter((button) => button instanceof HTMLButtonElement);
  }

  /** @param {SubmitEvent} event */
  onSubmit = (event) => {
    event.preventDefault();
    void this.addToBag();
  };

  onVariantChange = () => {
    this.showError('');
  };

  async addToBag() {
    if (!this.form || !this.cart || this.getAttribute('aria-busy') === 'true') return;
    const data = new FormData(this.form);
    const id = Number(data.get('id'));
    const quantity = Number(data.get('quantity') ?? 1);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(quantity) || quantity < 1) return;

    this.showError('');
    this.setBusy(true);
    const headerId = headerSectionId();
    try {
      const { sections } = await this.cart.add({ id, quantity }, headerId ? [headerId] : []);
      const bagLabel = refreshHeaderBag(sections, headerId);
      this.announce([this.dataset.labelAdded ?? '', bagLabel ?? ''].filter(Boolean).join(' '));
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      const message = errorMessage(error, this.dataset);
      this.showError(message);
      this.announce(message);
    } finally {
      this.setBusy(false);
    }
  }

  /** @param {boolean} busy */
  setBusy(busy) {
    this.setAttribute('aria-busy', String(busy));
    for (const button of this.buttons) {
      button.classList.toggle('is-loading', busy);
      // aria-disabled keeps focus on the button while the request runs; a disabled button would drop it.
      button.setAttribute('aria-disabled', String(busy));
    }
  }

  /** @param {string} message */
  showError(message) {
    for (const slot of this.root.querySelectorAll('[data-form-error]')) {
      if (!(slot instanceof HTMLElement)) continue;
      const text = slot.querySelector('[data-form-error-text]') ?? slot;
      text.textContent = message;
      slot.hidden = message === '';
    }
  }

  /** @param {string} message */
  announce(message) {
    const status = this.root.querySelector('[data-form-status]');
    if (status) status.textContent = message;
  }
}

if (!customElements.get('product-form')) customElements.define('product-form', ProductForm);
