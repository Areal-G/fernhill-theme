/**
 * Inserts markup in one go, as the parser does, so custom elements connect with their children in place.
 * Returns document.body for queries.
 */
export function mount(html: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = html;
  document.body.replaceChildren(template.content.cloneNode(true));
  return document.body;
}
