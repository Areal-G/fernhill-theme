// @ts-check

/**
 * Colour swatches and size buttons for a product's options. Each option is a group of radio
 * inputs; this element turns the checked values into a variant and keeps the page in step: the
 * form's variant select, the ?variant= URL, the price, the add-to-bag buttons and which values are
 * sold out. Without JavaScript the radios stay hidden and the variant select does the job.
 *
 * A value is sold out when no variant with it, and with the values chosen in the options before
 * it, can be bought. Earlier options never depend on later ones, so a shopper can always switch
 * colour even when the chosen size is sold out in every colour.
 */

/**
 * @typedef {object} PickerVariant
 * @property {number} id
 * @property {string[]} options - option values, in option order
 * @property {boolean} available
 * @property {string} label - "White · M"
 * @property {string} price_html - the price, rendered by the theme's price snippet
 * @property {string} add_label - "Add to bag · $45.00"
 */

/** @param {unknown} value @returns {value is PickerVariant} */
function isVariant(value) {
  if (typeof value !== 'object' || value === null) return false;
  const v = /** @type {Record<string, unknown>} */ (value);
  return (
    typeof v.id === 'number' &&
    Array.isArray(v.options) &&
    v.options.every((option) => typeof option === 'string') &&
    typeof v.available === 'boolean' &&
    typeof v.label === 'string' &&
    typeof v.price_html === 'string' &&
    typeof v.add_label === 'string'
  );
}

/**
 * @param {string} json - the contents of the variants script tag
 * @returns {PickerVariant[]}
 */
export function parseVariants(json) {
  const data = /** @type {unknown} */ (JSON.parse(json));
  if (!Array.isArray(data) || !data.every(isVariant)) throw new Error('variant-picker: the variant data is malformed');
  return data;
}

/**
 * @param {PickerVariant[]} variants
 * @param {string[]} options - one value per option, in option order
 * @returns {PickerVariant | null}
 */
export function findVariant(variants, options) {
  return (
    variants.find(
      (variant) =>
        variant.options.length === options.length && variant.options.every((value, index) => value === options[index]),
    ) ?? null
  );
}

/**
 * The values of one option that can be bought with the values chosen before it.
 * @param {PickerVariant[]} variants
 * @param {string[]} options - the current choice, one value per option
 * @param {number} position - 0-based index of the option
 * @returns {Set<string>}
 */
export function availableValues(variants, options, position) {
  const before = options.slice(0, position);
  const values = new Set();
  for (const variant of variants) {
    if (!variant.available) continue;
    if (before.every((value, index) => variant.options[index] === value)) values.add(variant.options[position]);
  }
  return /** @type {Set<string>} */ (values);
}

/**
 * @param {string} href - the current URL
 * @param {number | null} variantId
 * @returns {string}
 */
export function variantUrl(href, variantId) {
  const url = new URL(href);
  if (variantId === null) url.searchParams.delete('variant');
  else url.searchParams.set('variant', String(variantId));
  return url.toString();
}

export class VariantPicker extends HTMLElement {
  /** @type {PickerVariant[]} */
  variants = [];

  connectedCallback() {
    const data = this.querySelector('script[data-variants]');
    if (!data?.textContent) return;
    this.variants = parseVariants(data.textContent);
    this.addEventListener('change', this.onChange);
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
  }

  /** @returns {HTMLFieldSetElement[]} */
  get fieldsets() {
    return [...this.querySelectorAll('fieldset[data-option]')].filter(
      (element) => element instanceof HTMLFieldSetElement,
    );
  }

  /** @returns {string[]} */
  selectedOptions() {
    return this.fieldsets.map((fieldset) => {
      const checked = fieldset.querySelector('input[type="radio"]:checked');
      return checked instanceof HTMLInputElement ? checked.value : '';
    });
  }

  /** @param {Event} event */
  onChange = (event) => {
    if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'radio') return;
    this.select(this.selectedOptions());
  };

  /** @param {string[]} options */
  select(options) {
    const variant = findVariant(this.variants, options);
    this.updateOptions(options);
    this.updateSelect(variant);
    this.updateProduct(variant);
    window.history.replaceState(window.history.state, '', variantUrl(window.location.href, variant?.id ?? null));
    this.dispatchEvent(new CustomEvent('variant:change', { bubbles: true, detail: { variant } }));
  }

  /** @param {string[]} options */
  updateOptions(options) {
    this.fieldsets.forEach((fieldset, position) => {
      const available = availableValues(this.variants, options, position);
      for (const input of fieldset.querySelectorAll('input[type="radio"]')) {
        if (!(input instanceof HTMLInputElement)) continue;
        input.disabled = !available.has(input.value) && !input.checked;
        input.toggleAttribute('data-sold-out', !available.has(input.value));
      }
      const selected = fieldset.querySelector('[data-selected-value]');
      if (selected) selected.textContent = options[position] ?? '';
    });
  }

  /** @param {PickerVariant | null} variant */
  updateSelect(variant) {
    const select = this.querySelector('select[name="id"]');
    if (select instanceof HTMLSelectElement && variant) select.value = String(variant.id);
  }

  /**
   * The price, buttons and summary sit elsewhere in the section, outside this element.
   * @param {PickerVariant | null} variant
   */
  updateProduct(variant) {
    const root = this.closest('[data-product]') ?? document;
    for (const price of root.querySelectorAll('[data-product-price]')) {
      if (variant) price.innerHTML = variant.price_html;
    }
    for (const summary of root.querySelectorAll('[data-variant-label]')) {
      summary.textContent = variant?.label ?? '';
    }
    for (const button of root.querySelectorAll('[data-add-button]')) {
      if (!(button instanceof HTMLButtonElement)) continue;
      const label = button.querySelector('[data-add-label]') ?? button;
      if (!variant) {
        label.textContent = this.dataset.labelUnavailable ?? '';
      } else if (!variant.available) {
        label.textContent = this.dataset.labelSoldOut ?? '';
      } else {
        label.textContent = button.hasAttribute('data-with-price') ? variant.add_label : (this.dataset.labelAdd ?? '');
      }
      button.disabled = !variant?.available;
    }
  }
}

if (!customElements.get('variant-picker')) customElements.define('variant-picker', VariantPicker);
