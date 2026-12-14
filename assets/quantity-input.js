// @ts-check

/**
 * A number field with minus and plus buttons. The field alone works without JavaScript; the
 * buttons appear once this element is defined. Every change, typed or clicked, is kept within the
 * field's min and max and fires one bubbling `change` event from the field.
 */

/**
 * @typedef {object} QuantityBounds
 * @property {number} min
 * @property {number | null} max - null when there is no upper limit
 */

/**
 * @param {number} value
 * @param {QuantityBounds} bounds
 * @returns {number}
 */
export function clampQuantity(value, { min, max }) {
  if (!Number.isFinite(value)) return min;
  const whole = Math.round(value);
  if (whole < min) return min;
  if (max !== null && whole > max) return max;
  return whole;
}

/**
 * @param {HTMLInputElement} input
 * @returns {QuantityBounds}
 */
export function boundsOf(input) {
  const min = Number.parseInt(input.min, 10);
  const max = Number.parseInt(input.max, 10);
  return { min: Number.isNaN(min) ? 0 : min, max: Number.isNaN(max) ? null : max };
}

export class QuantityInput extends HTMLElement {
  /** @type {HTMLInputElement | null} */
  input = null;

  connectedCallback() {
    this.input = this.querySelector('input');
    this.addEventListener('click', this.onClick);
    this.input?.addEventListener('change', this.onInputChange);
    this.updateButtons();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
    this.input?.removeEventListener('change', this.onInputChange);
  }

  get value() {
    return this.input ? clampQuantity(Number(this.input.value), boundsOf(this.input)) : 0;
  }

  /**
   * Shows a quantity without firing `change`, e.g. to undo a change the shop refused.
   * @param {number} quantity
   */
  setValue(quantity) {
    if (!this.input) return;
    this.input.value = String(clampQuantity(quantity, boundsOf(this.input)));
    this.updateButtons();
  }

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const button = event.target instanceof Element ? event.target.closest('button[name]') : null;
    if (!this.input || !(button instanceof HTMLButtonElement) || !this.contains(button)) return;
    const step = button.name === 'plus' ? 1 : button.name === 'minus' ? -1 : 0;
    if (step === 0) return;
    const next = clampQuantity(this.value + step, boundsOf(this.input));
    if (next === Number(this.input.value)) return;
    this.input.value = String(next);
    this.updateButtons();
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  onInputChange = () => {
    if (!this.input) return;
    const clamped = String(this.value);
    if (this.input.value !== clamped) this.input.value = clamped;
    this.updateButtons();
  };

  updateButtons() {
    if (!this.input) return;
    const { min, max } = boundsOf(this.input);
    const value = this.value;
    for (const button of this.querySelectorAll('button[name]')) {
      if (!(button instanceof HTMLButtonElement)) continue;
      const atLimit = button.name === 'minus' ? value <= min : button.name === 'plus' && max !== null && value >= max;
      // aria-disabled rather than disabled, so a keyboard user who reaches the limit keeps focus on the button.
      button.setAttribute('aria-disabled', String(atLimit));
    }
  }
}

if (!customElements.get('quantity-input')) customElements.define('quantity-input', QuantityInput);
