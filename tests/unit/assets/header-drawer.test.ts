// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import '../../../assets/header-drawer.js';

/** Inserts the markup in one go, as the parser does, so the element connects with its children in place. */
function mount(className: string) {
  const template = document.createElement('template');
  template.innerHTML = `
    <header-drawer class="${className}">
      <details>
        <summary aria-label="Menu">Menu</summary>
        <nav><a href="/a">A</a><a href="/b">B</a></nav>
      </details>
    </header-drawer>
    <p id="outside">Outside</p>`;
  document.body.replaceChildren(template.content.cloneNode(true));
  const element = document.querySelector('header-drawer');
  const details = document.querySelector('details');
  const summary = document.querySelector('summary');
  const links = [...document.querySelectorAll('a')];
  if (!element || !details || !summary || links.length !== 2) throw new Error('Fixture markup is incomplete');
  return { element, details, summary, links };
}

function setOpen(details: HTMLDetailsElement, open: boolean) {
  details.open = open;
  details.dispatchEvent(new Event('toggle'));
}

function press(target: Element, key: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('header-drawer', () => {
  beforeEach(() => {
    document.body.className = '';
  });

  it('mirrors the open state on the toggle', () => {
    const { details, summary } = mount('header__drawer');
    expect(summary.getAttribute('aria-expanded')).toBe('false');
    setOpen(details, true);
    expect(summary.getAttribute('aria-expanded')).toBe('true');
  });

  it('moves focus to the first link and locks the page while the drawer is open', () => {
    const { details, links } = mount('header__drawer');
    setOpen(details, true);
    expect(document.activeElement).toBe(links[0]);
    expect(document.body.classList.contains('has-open-drawer')).toBe(true);
    setOpen(details, false);
    expect(document.body.classList.contains('has-open-drawer')).toBe(false);
  });

  it('does not lock the page for the search panel', () => {
    const { details } = mount('header__search');
    setOpen(details, true);
    expect(document.body.classList.contains('has-open-drawer')).toBe(false);
  });

  it('closes on Escape and returns focus to the toggle', () => {
    const { details, summary, links } = mount('header__drawer');
    setOpen(details, true);
    const event = press(links[0] ?? summary, 'Escape');
    expect(event.defaultPrevented).toBe(true);
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
  });

  it('ignores keys while closed', () => {
    const { summary } = mount('header__drawer');
    expect(press(summary, 'Escape').defaultPrevented).toBe(false);
  });

  it('wraps Tab from the last link to the toggle and Shift+Tab back', () => {
    const { details, summary, links } = mount('header__drawer');
    setOpen(details, true);
    links[1]?.focus();
    expect(press(links[1] ?? summary, 'Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(summary);
    expect(press(summary, 'Tab', true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(links[1]);
  });

  it('lets Tab move normally inside the drawer', () => {
    const { details, summary, links } = mount('header__drawer');
    setOpen(details, true);
    expect(press(links[0] ?? summary, 'Tab').defaultPrevented).toBe(false);
  });

  it('closes on a click outside without taking focus', () => {
    const { details, links } = mount('header__search');
    setOpen(details, true);
    document.getElementById('outside')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(links[0]);
  });

  it('stays open on a click inside', () => {
    const { details, links } = mount('header__search');
    setOpen(details, true);
    links[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(details.open).toBe(true);
  });
});
