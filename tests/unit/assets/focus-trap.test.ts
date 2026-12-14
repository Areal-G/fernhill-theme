// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { focusableIn, trapTab } from '../../../assets/focus-trap.js';
import { mount } from './support/mount.ts';

const panel = () =>
  mount(`
    <div>
      <button type="button" id="first">Close</button>
      <input type="hidden" name="skip">
      <input id="disabled" disabled>
      <a id="no-href">Not a link</a>
      <select id="sort"><option>A</option></select>
      <a href="/all" id="last">Clear all</a>
    </div>`);

function tab(shiftKey = false) {
  return new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
}

describe('focusableIn', () => {
  it('lists the controls that can take focus, in page order', () => {
    const root = panel();
    expect(focusableIn(root).map((element) => element.id)).toEqual(['first', 'sort', 'last']);
  });
});

describe('trapTab', () => {
  it('wraps Tab from the last control to the first', () => {
    const root = panel();
    const elements = focusableIn(root);
    elements[2]?.focus();
    const event = tab();
    trapTab(event, elements);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('first');
  });

  it('wraps Shift+Tab from the first control to the last', () => {
    const root = panel();
    const elements = focusableIn(root);
    elements[0]?.focus();
    const event = tab(true);
    trapTab(event, elements);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('last');
  });

  it('leaves Tab alone in the middle of the panel and when there is nothing to focus', () => {
    const root = panel();
    const elements = focusableIn(root);
    elements[1]?.focus();
    const middle = tab();
    trapTab(middle, elements);
    expect(middle.defaultPrevented).toBe(false);
    const empty = tab();
    trapTab(empty, []);
    expect(empty.defaultPrevented).toBe(false);
  });
});
