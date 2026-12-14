// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { clampQuantity, type QuantityInput } from '../../../assets/quantity-input.js';
import { mount } from './support/mount.ts';

function stepper(attributes: string) {
  const root = mount(`
    <quantity-input>
      <button type="button" name="minus">Less</button>
      <input type="number" ${attributes}>
      <button type="button" name="plus">More</button>
    </quantity-input>`);
  const element = root.querySelector<QuantityInput>('quantity-input');
  const input = root.querySelector('input');
  const [minus, plus] = root.querySelectorAll('button');
  if (!element || !input || !minus || !plus) throw new Error('Fixture markup is incomplete');
  const changes = vi.fn();
  input.addEventListener('change', changes);
  return { element, input, minus, plus, changes };
}

describe('clampQuantity', () => {
  it('keeps whole numbers within the bounds', () => {
    expect(clampQuantity(3, { min: 1, max: 5 })).toBe(3);
    expect(clampQuantity(0, { min: 1, max: 5 })).toBe(1);
    expect(clampQuantity(9, { min: 1, max: 5 })).toBe(5);
    expect(clampQuantity(2.6, { min: 1, max: null })).toBe(3);
    expect(clampQuantity(500, { min: 1, max: null })).toBe(500);
  });

  it('falls back to the minimum for values that are not numbers', () => {
    expect(clampQuantity(Number.NaN, { min: 1, max: 5 })).toBe(1);
    expect(clampQuantity(Number.POSITIVE_INFINITY, { min: 0, max: null })).toBe(0);
  });
});

describe('quantity-input', () => {
  it('steps up and down and fires one change each time', () => {
    const { input, minus, plus, changes } = stepper('value="2" min="1"');
    plus.click();
    expect(input.value).toBe('3');
    minus.click();
    minus.click();
    expect(input.value).toBe('1');
    expect(changes).toHaveBeenCalledTimes(3);
  });

  it('stops at the minimum and marks the button as unavailable', () => {
    const { input, minus, changes } = stepper('value="1" min="1"');
    expect(minus.getAttribute('aria-disabled')).toBe('true');
    minus.click();
    expect(input.value).toBe('1');
    expect(changes).not.toHaveBeenCalled();
  });

  it('stops at the maximum', () => {
    const { input, plus, minus, changes } = stepper('value="2" min="1" max="3"');
    plus.click();
    plus.click();
    expect(input.value).toBe('3');
    expect(plus.getAttribute('aria-disabled')).toBe('true');
    expect(minus.getAttribute('aria-disabled')).toBe('false');
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('pulls a typed value back within the bounds before others hear the change', () => {
    const { input } = stepper('value="2" min="1" max="10"');
    const seen: string[] = [];
    document.body.addEventListener('change', () => seen.push(input.value));
    input.value = '40';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.value = '';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(seen).toEqual(['10', '1']);
  });

  it('shows a value without announcing a change', () => {
    const { element, input, changes } = stepper('value="5" min="1"');
    element.setValue(4);
    expect(input.value).toBe('4');
    expect(element.value).toBe(4);
    expect(changes).not.toHaveBeenCalled();
  });
});
