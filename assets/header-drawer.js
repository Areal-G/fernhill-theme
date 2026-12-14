// @ts-check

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
      this.trapFocus(event);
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
    return /** @type {HTMLElement[]} */ ([
      ...(this.details?.querySelectorAll('summary, a[href], button, input:not([type="hidden"])') ?? []),
    ]);
  }

  firstFocusable() {
    return this.focusables().find((element) => element !== this.summary);
  }

  /** @param {KeyboardEvent} event */
  trapFocus(event) {
    const elements = this.focusables();
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

if (!customElements.get('header-drawer')) customElements.define('header-drawer', HeaderDrawer);
