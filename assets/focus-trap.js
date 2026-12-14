// @ts-check

/**
 * Keyboard helpers shared by the modal panels (the header's phone menu, the collection filter drawer):
 * which controls in a panel can take focus, and keeping Tab inside the panel while it is open.
 */

const FOCUSABLE =
  'summary, a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';

/**
 * The controls inside `root` that can take focus, in page order.
 * @param {ParentNode} root
 * @returns {HTMLElement[]}
 */
export function focusableIn(root) {
  return /** @type {HTMLElement[]} */ ([...root.querySelectorAll(FOCUSABLE)]);
}

/**
 * Wraps Tab from the last control to the first, and Shift+Tab from the first to the last.
 * @param {KeyboardEvent} event - a Tab keydown
 * @param {HTMLElement[]} elements - the panel's focusable controls, in page order
 */
export function trapTab(event, elements) {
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
