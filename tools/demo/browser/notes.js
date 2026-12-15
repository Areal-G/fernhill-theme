// @ts-check

/**
 * The demo has no checkout and keeps no accounts, so forms that would leave the page, and Sign out, get a
 * short note instead. The theme's own scripts run first: a form they already handled (the product form, a bag that is
 * waiting for a fix) is left alone.
 */

export const NOTES = {
  checkout: 'Checkout is turned off on this site.',
  newsletter: 'Sign-ups are turned off on this site.',
  register: 'New accounts are turned off on this site.',
  signOut: 'Signing out is turned off on this site.',
  recover: 'Password emails are turned off on this site.',
  address: 'Addresses are not saved on this site.',
  other: 'This form is turned off on this site.',
};

/** Form types (Shopify's hidden form_type field) and the note each gets. */
const FORM_NOTES = /** @type {Record<string, string>} */ ({
  customer: NOTES.newsletter,
  create_customer: NOTES.register,
  recover_customer_password: NOTES.recover,
  customer_address: NOTES.address,
});

const NOTE_SECONDS = 8;
/** Long enough for screen readers to notice the region was emptied before the note comes back. */
const REFILL_MS = 50;

/**
 * Shows a note in the page's live region (div[data-demo-note]) for a few seconds.
 * @param {Document} doc
 * @param {string} message
 */
export function showNote(doc, message) {
  const region = doc.querySelector('[data-demo-note]');
  if (!(region instanceof HTMLElement)) return;
  // Emptied first, so the same note said twice is read out twice.
  region.textContent = '';
  const view = doc.defaultView;
  if (!view) return;
  view.clearTimeout(Number(region.dataset.timer));
  view.setTimeout(() => {
    region.textContent = message;
  }, REFILL_MS);
  region.dataset.timer = String(
    view.setTimeout(() => {
      region.textContent = '';
    }, NOTE_SECONDS * 1000),
  );
}

/**
 * @param {HTMLFormElement} form
 * @returns {string}
 */
export function formType(form) {
  const field = form.elements.namedItem('form_type');
  return field instanceof HTMLInputElement ? field.value : '';
}

/**
 * @param {Document} doc
 * @returns {() => void} stops handling forms
 */
export function handleForms(doc) {
  /** @param {SubmitEvent} event */
  const onSubmit = (event) => {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;
    if ((form.getAttribute('method') ?? 'get').toLowerCase() !== 'post') return;
    event.preventDefault();
    const type = formType(form);
    const submitter = event.submitter;
    if (type === 'cart' && submitter instanceof HTMLButtonElement && submitter.name === 'checkout') {
      showNote(doc, NOTES.checkout);
    } else {
      showNote(doc, FORM_NOTES[type] ?? NOTES.other);
    }
  };
  doc.addEventListener('submit', onSubmit);
  return () => {
    doc.removeEventListener('submit', onSubmit);
  };
}

/**
 * Every visitor is the signed-in staff member, so the account's Sign out link shows a note and stays on the page.
 * @param {Document} doc
 * @returns {() => void} stops handling the link
 */
export function handleSignOut(doc) {
  /** @param {MouseEvent} event */
  const onClick = (event) => {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    if (!event.target.closest('a[href="/account/logout"]')) return;
    event.preventDefault();
    showNote(doc, NOTES.signOut);
  };
  doc.addEventListener('click', onClick);
  return () => {
    doc.removeEventListener('click', onClick);
  };
}
