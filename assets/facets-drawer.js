// @ts-check

/**
 * Turns the filter panel into a full-screen drawer on phones. The toggle that controls it
 * (aria-controls) appears only once this script runs, so without JavaScript the filters stay on the
 * page as a plain form. While open, the panel is a modal dialog: focus moves into it, Tab stays
 * inside, and Escape, the close button or applying the form closes it and returns focus to the toggle.
 * On wide screens the panel is a sidebar and the toggle is hidden, so none of this applies.
 */
class FacetsDrawer extends HTMLElement {
  /** @type {HTMLButtonElement | null} */
  toggle = null;

  /** @type {HTMLFormElement | null} */
  form = null;

  /** The panel's role while it is not a dialog, e.g. "region" for the sidebar. */
  restingRole = '';

  connectedCallback() {
    const toggle = document.querySelector(`[aria-controls="${CSS.escape(this.id)}"]`);
    if (!(toggle instanceof HTMLButtonElement)) return;
    this.toggle = toggle;
    this.form = this.closest('form');
    this.restingRole = this.getAttribute('role') ?? '';
    this.setAttribute('data-enhanced', '');
    toggle.hidden = false;
    toggle.addEventListener('click', this.onToggleClick);
    this.addEventListener('keydown', this.onKeyDown);
    this.addEventListener('click', this.onClick);
    this.form?.addEventListener('submit', this.onSubmit);
  }

  disconnectedCallback() {
    this.toggle?.removeEventListener('click', this.onToggleClick);
    this.removeEventListener('keydown', this.onKeyDown);
    this.removeEventListener('click', this.onClick);
    this.form?.removeEventListener('submit', this.onSubmit);
    document.body.classList.remove('has-open-drawer');
  }

  get isOpen() {
    return this.hasAttribute('data-open');
  }

  open() {
    if (this.isOpen) return;
    this.setAttribute('data-open', '');
    this.setAttribute('role', 'dialog');
    this.setAttribute('aria-modal', 'true');
    this.toggle?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('has-open-drawer');
    const closeButton = this.querySelector('[data-drawer-close]');
    const target = closeButton instanceof HTMLElement ? closeButton : this.focusables()[0];
    target?.focus();
  }

  /** @param {boolean} [returnFocus] */
  close(returnFocus = true) {
    if (!this.isOpen) return;
    this.removeAttribute('data-open');
    if (this.restingRole) this.setAttribute('role', this.restingRole);
    else this.removeAttribute('role');
    this.removeAttribute('aria-modal');
    this.toggle?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('has-open-drawer');
    if (returnFocus) this.toggle?.focus();
  }

  onToggleClick = () => {
    this.open();
  };

  /** @param {MouseEvent} event */
  onClick = (event) => {
    if (event.target instanceof Element && event.target.closest('[data-drawer-close]')) this.close();
  };

  onSubmit = () => {
    this.close();
  };

  /** @param {KeyboardEvent} event */
  onKeyDown = (event) => {
    if (!this.isOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  };

  /** Fields and links in the panel that can take focus, in page order. */
  focusables() {
    const selector = 'summary, a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select';
    return /** @type {HTMLElement[]} */ ([...this.querySelectorAll(selector)]);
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

if (!customElements.get('facets-drawer')) customElements.define('facets-drawer', FacetsDrawer);
