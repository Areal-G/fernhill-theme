// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleForms, handleSignOut, NOTES, showNote } from '../../../tools/demo/browser/notes.js';
import { mount } from '../assets/support/mount.ts';

const region = () => document.querySelector('[data-demo-note]');

function form(type: string, buttons = '<button type="submit">Send</button>') {
  return `<form method="post" action="/somewhere"><input type="hidden" name="form_type" value="${type}">${buttons}</form>`;
}

function submit(selector = 'button') {
  const button = document.querySelector(selector);
  if (!(button instanceof HTMLButtonElement)) throw new Error(`No ${selector}`);
  button.click();
}

let stop: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe('demo notes', () => {
  it('shows a note in the live region, then clears it', () => {
    mount('<p role="status" data-demo-note></p>');
    showNote(document, 'Hello');
    vi.advanceTimersByTime(50);
    expect(region()?.textContent).toBe('Hello');
    vi.advanceTimersByTime(8000);
    expect(region()?.textContent).toBe('');
  });

  it('says checkout is turned off instead of leaving the bag', () => {
    mount(
      `${form('cart', '<button type="submit" name="checkout">Check out</button>')}<p role="status" data-demo-note></p>`,
    );
    stop = handleForms(document);
    submit('[name="checkout"]');
    vi.advanceTimersByTime(50);
    expect(region()?.textContent).toBe(NOTES.checkout);
    expect(NOTES.checkout).toBe('Checkout is turned off on this site.');
    expect(Object.values(NOTES).join(' ')).not.toMatch(/demo/i);
  });

  it('leaves a form alone when the theme already handled it', () => {
    mount(`${form('cart', '<button type="submit" name="checkout">Check out</button>')}<p data-demo-note></p>`);
    document.querySelector('form')?.addEventListener('submit', (event) => {
      event.preventDefault();
    });
    stop = handleForms(document);
    submit();
    vi.advanceTimersByTime(50);
    expect(region()?.textContent).toBe('');
  });

  it('gives each kind of form its own note', () => {
    for (const [type, note] of [
      ['customer', NOTES.newsletter],
      ['create_customer', NOTES.register],
      ['recover_customer_password', NOTES.recover],
      ['customer_address', NOTES.address],
      ['contact', NOTES.other],
    ] as const) {
      mount(`${form(type)}<p data-demo-note></p>`);
      stop = handleForms(document);
      submit();
      vi.advanceTimersByTime(50);
      expect(region()?.textContent, type).toBe(note);
      stop();
    }
  });

  it('keeps Sign out on the page with a note', () => {
    mount('<a href="/account/logout">Sign out</a><p data-demo-note></p>');
    stop = handleSignOut(document);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.querySelector('a')?.dispatchEvent(event);
    vi.advanceTimersByTime(50);
    expect(event.defaultPrevented).toBe(true);
    expect(region()?.textContent).toBe(NOTES.signOut);
  });

  it('lets forms that only read, such as search, go ahead', () => {
    mount('<form action="/search"><input name="q"><button type="submit">Search</button></form><p data-demo-note></p>');
    stop = handleForms(document);
    const event = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    document.querySelector('form')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('never uses words that make the shop sound broken', () => {
    for (const note of Object.values(NOTES)) expect(note).not.toMatch(/fake|mock|dummy|local data|not real/i);
  });
});
