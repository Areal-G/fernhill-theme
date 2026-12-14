// @ts-check
import { parseHtml } from './section-html.js';

/**
 * "Wear it with": asks Shopify's Recommendations API for this section once it comes near the
 * screen, and swaps in the picks when the answer has any. Until then, and whenever the API has
 * nothing to add, the hand-picked collection rendered with the page stays.
 */
export class ProductRecommendations extends HTMLElement {
  /** @type {IntersectionObserver | null} */
  observer = null;

  connectedCallback() {
    if (!('IntersectionObserver' in window)) {
      void this.load();
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        this.observer?.disconnect();
        void this.load();
      },
      { rootMargin: '0px 0px 400px 0px' },
    );
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
  }

  async load() {
    const url = this.dataset.url;
    if (!url) return;
    /** @type {Response} */
    let response;
    try {
      response = await fetch(url);
    } catch {
      // Recommendations are extra: the page already shows the hand-picked products, or nothing.
      return;
    }
    if (!response.ok) return;
    const fresh = parseHtml(await response.text()).querySelector('product-recommendations');
    if (fresh?.querySelector('[data-recommendation]')) this.replaceChildren(...fresh.childNodes);
  }
}

if (!customElements.get('product-recommendations')) {
  customElements.define('product-recommendations', ProductRecommendations);
}
