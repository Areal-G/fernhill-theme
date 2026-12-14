// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  availableValues,
  findVariant,
  parseVariants,
  variantUrl,
  type PickerVariant,
} from '../../../assets/variant-picker.js';
import { mount } from './support/mount.ts';

const COLOURS = ['White', 'Black'];
const SIZES = ['S', 'M', '3XL'];

// 3XL is sold out in every colour and M is sold out in Black, as Shopify would report it.
const variants: PickerVariant[] = COLOURS.flatMap((colour, c) =>
  SIZES.map((size, s) => ({
    id: 100 + c * 10 + s,
    options: [colour, size],
    available: size !== '3XL' && !(colour === 'Black' && size === 'M'),
    label: `${colour} · ${size}`,
    price_html: `<span class="price">$${String(40 + s)}.00</span>`,
    add_label: `Add to bag · $${String(40 + s)}.00`,
  })),
);

function radios(name: string, values: string[], checked: string) {
  return values
    .map(
      (value, index) =>
        `<input type="radio" id="${name}-${String(index)}" name="${name}" value="${value}"${value === checked ? ' checked' : ''}>` +
        `<label for="${name}-${String(index)}">${value}</label>`,
    )
    .join('');
}

function picker(colour = 'White', size = 'S', data: PickerVariant[] = variants) {
  const root = mount(`
    <section data-product>
      <variant-picker data-label-add="Add to bag" data-label-sold-out="Sold out" data-label-unavailable="Unavailable">
        <fieldset data-option><legend>Colour: <span data-selected-value>${colour}</span></legend>${radios('colour', COLOURS, colour)}</fieldset>
        <fieldset data-option><legend>Size: <span data-selected-value>${size}</span></legend>${radios('size', SIZES, size)}</fieldset>
        <select name="id">${variants.map((v) => `<option value="${String(v.id)}">${v.label}</option>`).join('')}</select>
        <script type="application/json" data-variants>${JSON.stringify(data)}</script>
      </variant-picker>
      <div data-product-price></div>
      <span data-variant-label></span>
      <button type="submit" data-add-button data-with-price><span data-add-label></span></button>
      <button type="submit" data-add-button><span data-add-label></span></button>
    </section>`);
  const input = (name: string, value: string) => {
    const element = root.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (!element) throw new Error(`No ${name} ${value}`);
    return element;
  };
  const choose = (name: string, value: string) => {
    const element = input(name, value);
    element.checked = true;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const select = root.querySelector('select');
  const [main, sticky] = root.querySelectorAll<HTMLButtonElement>('[data-add-button]');
  if (!select || !main || !sticky) throw new Error('Fixture markup is incomplete');
  return { root, input, choose, select, main, sticky };
}

describe('variant data', () => {
  it('finds the variant for a set of option values', () => {
    expect(findVariant(variants, ['Black', 'S'])?.id).toBe(110);
    expect(findVariant(variants, ['Black'])).toBeNull();
    expect(findVariant(variants, ['Navy', 'S'])).toBeNull();
  });

  it('marks values sold out from the choices before them only', () => {
    expect([...availableValues(variants, ['White', '3XL'], 0)]).toEqual(['White', 'Black']);
    expect([...availableValues(variants, ['White', '3XL'], 1)]).toEqual(['S', 'M']);
    expect([...availableValues(variants, ['Black', 'S'], 1)]).toEqual(['S']);
  });

  it('rejects malformed variant data', () => {
    expect(parseVariants(JSON.stringify(variants))).toHaveLength(6);
    expect(() => parseVariants('[{"id": "1"}]')).toThrow('malformed');
    expect(() => parseVariants('{}')).toThrow('malformed');
  });

  it('sets and clears the variant in a URL, keeping other parameters', () => {
    expect(variantUrl('https://shop.test/products/jacket?ref=home', 101)).toBe(
      'https://shop.test/products/jacket?ref=home&variant=101',
    );
    expect(variantUrl('https://shop.test/products/jacket?variant=100', 102)).toBe(
      'https://shop.test/products/jacket?variant=102',
    );
    expect(variantUrl('https://shop.test/products/jacket?variant=100', null)).toBe('https://shop.test/products/jacket');
  });
});

describe('variant-picker', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/products/jacket');
  });

  it('selects the variant for the chosen values and updates the page', () => {
    const { root, choose, select, main, sticky } = picker();
    const changes = vi.fn();
    root.addEventListener('variant:change', changes);
    choose('size', 'M');

    expect(select.value).toBe('101');
    expect(window.location.search).toBe('?variant=101');
    expect(root.querySelector('[data-product-price]')?.innerHTML).toBe('<span class="price">$41.00</span>');
    expect(root.querySelector('[data-variant-label]')?.textContent).toBe('White · M');
    expect(root.querySelectorAll('[data-selected-value]')[1]?.textContent).toBe('M');
    expect(main.textContent).toBe('Add to bag · $41.00');
    expect(sticky.textContent).toBe('Add to bag');
    expect(main.disabled).toBe(false);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('disables the add buttons for a sold-out variant', () => {
    const { choose, main, sticky } = picker();
    choose('size', '3XL');
    expect(main.textContent).toBe('Sold out');
    expect(sticky.textContent).toBe('Sold out');
    expect(main.disabled).toBe(true);
    expect(sticky.disabled).toBe(true);
  });

  it('strikes out and disables sizes that are sold out in the chosen colour', () => {
    const { input, choose } = picker();
    expect(input('size', 'M').disabled).toBe(false);
    choose('colour', 'Black');
    expect(input('size', 'M').disabled).toBe(true);
    expect(input('size', 'M').hasAttribute('data-sold-out')).toBe(true);
    expect(input('size', 'S').hasAttribute('data-sold-out')).toBe(false);
  });

  it('keeps the chosen value selectable when it is sold out, and colours always open', () => {
    const { input, choose } = picker();
    choose('size', '3XL');
    expect(input('size', '3XL').disabled).toBe(false);
    expect(input('size', '3XL').hasAttribute('data-sold-out')).toBe(true);
    expect(input('colour', 'Black').disabled).toBe(false);
  });

  it('says a combination that does not exist is unavailable', () => {
    const { choose, main } = picker(
      'White',
      'S',
      variants.filter((variant) => variant.id !== 110),
    );
    choose('colour', 'Black');
    expect(main.textContent).toBe('Unavailable');
    expect(main.disabled).toBe(true);
    expect(window.location.search).toBe('');
  });
});
