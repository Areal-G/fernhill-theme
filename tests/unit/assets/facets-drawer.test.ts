// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import '../../../assets/facets-drawer.js';

/** Inserts the markup in one go, as the parser does, so the element connects with its children in place. */
function mount() {
  const template = document.createElement('template');
  template.innerHTML = `
    <form id="Form">
      <facets-drawer id="Drawer" role="region" aria-labelledby="Heading">
        <h2 id="Heading">Filters</h2>
        <a id="Clear" href="/collections/workwear">Clear all</a>
        <button id="Close" type="button" data-drawer-close>Close</button>
        <input id="Jacket" type="checkbox" name="filter.p.product_type" value="Jacket">
        <input id="Hidden" type="hidden" name="q" value="x">
        <button id="Apply" type="submit">Show results</button>
      </facets-drawer>
      <button id="Toggle" type="button" aria-controls="Drawer" aria-expanded="false" hidden>Filters</button>
    </form>`;
  document.body.replaceChildren(template.content.cloneNode(true));
  const byId = <T extends HTMLElement>(id: string, type: new () => T): T => {
    const element = document.getElementById(id);
    if (!(element instanceof type)) throw new Error(`Fixture markup is missing #${id}`);
    return element;
  };
  return {
    drawer: byId('Drawer', HTMLElement),
    toggle: byId('Toggle', HTMLButtonElement),
    clear: byId('Clear', HTMLAnchorElement),
    close: byId('Close', HTMLButtonElement),
    apply: byId('Apply', HTMLButtonElement),
    form: byId('Form', HTMLFormElement),
  };
}

function press(target: Element, key: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('facets-drawer', () => {
  beforeEach(() => {
    document.body.className = '';
  });

  it('shows its toggle only once the script runs', () => {
    const { toggle, drawer } = mount();
    expect(toggle.hidden).toBe(false);
    expect(drawer.hasAttribute('data-enhanced')).toBe(true);
  });

  it('opens as a modal dialog, moves focus to the close button and locks the page', () => {
    const { toggle, drawer, close } = mount();
    toggle.click();
    expect(drawer.hasAttribute('data-open')).toBe(true);
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-modal')).toBe('true');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(close);
    expect(document.body.classList.contains('has-open-drawer')).toBe(true);
  });

  it('closes on Escape, goes back to a region and returns focus to the toggle', () => {
    const { toggle, drawer, close } = mount();
    toggle.click();
    const event = press(close, 'Escape');
    expect(event.defaultPrevented).toBe(true);
    expect(drawer.hasAttribute('data-open')).toBe(false);
    expect(drawer.getAttribute('role')).toBe('region');
    expect(drawer.hasAttribute('aria-modal')).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
    expect(document.body.classList.contains('has-open-drawer')).toBe(false);
  });

  it('closes with the close button', () => {
    const { toggle, drawer, close } = mount();
    toggle.click();
    close.click();
    expect(drawer.hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });

  it('closes when the form is applied', () => {
    const { toggle, drawer, form } = mount();
    toggle.click();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(drawer.hasAttribute('data-open')).toBe(false);
  });

  it('wraps Tab from the last control to the first and Shift+Tab back, skipping hidden fields', () => {
    const { toggle, clear, apply } = mount();
    toggle.click();
    apply.focus();
    expect(press(apply, 'Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(clear);
    expect(press(clear, 'Tab', true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(apply);
  });

  it('lets Tab move normally between controls inside', () => {
    const { toggle, close } = mount();
    toggle.click();
    expect(press(close, 'Tab').defaultPrevented).toBe(false);
  });

  it('ignores keys while closed, as the sidebar on wide screens', () => {
    const { close, drawer } = mount();
    expect(press(close, 'Escape').defaultPrevented).toBe(false);
    expect(press(close, 'Tab').defaultPrevented).toBe(false);
    expect(drawer.getAttribute('role')).toBe('region');
  });

  it('stays a plain panel when no toggle controls it', () => {
    document.body.innerHTML = '<facets-drawer id="Alone"><a href="/">Link</a></facets-drawer>';
    expect(document.getElementById('Alone')?.hasAttribute('data-enhanced')).toBe(false);
  });
});
