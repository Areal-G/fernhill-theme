// @ts-check
import { focusableIn, trapTab } from './focus-trap.js';

/**
 * Wraps a <details> in the header (the phone menu, the search panel) and adds what <details> lacks:
 * Escape closes it, a click outside closes it, focus moves into the panel and returns to the toggle,
 * and Tab stays inside the open menu drawer. Without JavaScript the <details> still opens and closes.
 */
class HeaderDrawer extends HTMLElement {
  /** @type {HTMLDetailsElement | null} */
  details = null;

  /** @type {HTMLElement | null} */
  summary = null;

  connectedCallback() {
    this.details = this.querySelector('details');
    this.summary = this.querySelector('summary');
    if (!this.details || !this.summary) return;
    this.summary.setAttribute('aria-expanded', String(this.details.open));
    this.details.addEventListener('toggle', this.onToggle);
    this.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback() {
    this.details?.removeEventListener('toggle', this.onToggle);
    this.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('click', this.onDocumentClick);
  }

  onToggle = () => {
    if (!this.details || !this.summary) return;
    const open = this.details.open;
    this.summary.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('has-open-drawer', open && this.isDrawer());
    if (open) {
      document.addEventListener('click', this.onDocumentClick);
      this.firstFocusable()?.focus();
    } else {
      document.removeEventListener('click', this.onDocumentClick);
    }
  };

  /** @param {KeyboardEvent} event */
  onKeyDown = (event) => {
    if (!this.details?.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Tab' && this.isDrawer()) {
      trapTab(event, this.focusables());
    }
  };

  /** @param {MouseEvent} event */
  onDocumentClick = (event) => {
    if (event.target instanceof Node && !this.contains(event.target)) this.close(false);
  };

  /** @param {boolean} [returnFocus] */
  close(returnFocus = true) {
    if (!this.details) return;
    this.details.open = false;
    if (returnFocus) this.summary?.focus();
  }

  isDrawer() {
    return this.classList.contains('header__drawer');
  }

  focusables() {
    return this.details ? focusableIn(this.details) : [];
  }

  firstFocusable() {
    return this.focusables().find((element) => element !== this.summary);
  }
}

if (!customElements.get('header-drawer')) customElements.define('header-drawer', HeaderDrawer);
