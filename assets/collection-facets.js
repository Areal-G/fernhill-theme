// @ts-check

/**
 * Updates a collection in place when a filter, the sort or a page link changes. It builds the
 * storefront URL from the filter form, asks Shopify's Section Rendering API for this section only
 * (?section_id=), swaps every [data-facets-region] for the new one and keeps keyboard focus where it
 * was. A newer request aborts an older one, so a slow response never overwrites a newer state.
 * Without JavaScript the form is a plain GET form and the links are plain links.
 */
class CollectionFacets extends HTMLElement {
  /** @type {AbortController | null} */
  controller = null;

  /** @type {HTMLFormElement | null} */
  form = null;

  /**
   * The query for a form's values: empty fields (an unused price box) and the page number are left
   * out, because a new filter or sort starts again from the first page.
   * @param {FormData} data
   * @returns {URLSearchParams}
   */
  static searchParams(data) {
    const params = new URLSearchParams();
    for (const [name, value] of data) {
      if (typeof value !== 'string' || name === 'page') continue;
      const trimmed = value.trim();
      if (trimmed !== '') params.append(name, trimmed);
    }
    return params;
  }

  /**
   * @param {string} pathname
   * @param {URLSearchParams} params
   * @returns {string}
   */
  static pageUrl(pathname, params) {
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  /**
   * The same page, asking Shopify to render only one section.
   * @param {string} url - a path with an optional query
   * @param {string} sectionId
   * @returns {string}
   */
  static sectionUrl(url, sectionId) {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.set('section_id', sectionId);
    return `${parsed.pathname}${parsed.search}`;
  }

  connectedCallback() {
    this.form = this.querySelector('form');
    this.setAttribute('data-enhanced', '');
    this.addEventListener('change', this.onChange);
    this.addEventListener('submit', this.onSubmit);
    this.addEventListener('click', this.onClick);
    window.addEventListener('popstate', this.onPopState);
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
    this.removeEventListener('submit', this.onSubmit);
    this.removeEventListener('click', this.onClick);
    window.removeEventListener('popstate', this.onPopState);
    this.controller?.abort();
  }

  get sectionId() {
    return this.getAttribute('data-section-id') ?? '';
  }

  /** @param {Event} event */
  onChange = (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
    if (field.form && field.form === this.form) void this.applyForm();
  };

  /** @param {SubmitEvent} event */
  onSubmit = (event) => {
    if (event.target !== this.form) return;
    event.preventDefault();
    void this.applyForm();
  };

  /** @param {MouseEvent} event */
  onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[data-facets-link]') : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    event.preventDefault();
    void this.navigate(`${url.pathname}${url.search}`);
  };

  onPopState = () => {
    void this.render(`${window.location.pathname}${window.location.search}`);
  };

  applyForm() {
    if (!this.form) return Promise.resolve();
    const params = CollectionFacets.searchParams(new FormData(this.form));
    const pathname = new URL(this.form.action, window.location.href).pathname;
    return this.navigate(CollectionFacets.pageUrl(pathname, params));
  }

  /** @param {string} url */
  navigate(url) {
    window.history.pushState({ facets: true }, '', url);
    return this.render(url);
  }

  /**
   * Fetches the section for `url` and swaps it in. If the request fails, the browser loads the page
   * normally instead, so the shopper still gets the results they asked for.
   * @param {string} url
   * @returns {Promise<void>}
   */
  async render(url) {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.setBusy(true);
    try {
      const response = await fetch(CollectionFacets.sectionUrl(url, this.sectionId), { signal: controller.signal });
      if (!response.ok) throw new Error(`The filtered page answered ${response.status}`);
      const html = await response.text();
      if (!controller.signal.aborted) this.swap(html);
    } catch {
      if (controller.signal.aborted) return;
      window.location.assign(url);
    } finally {
      if (this.controller === controller) {
        this.controller = null;
        this.setBusy(false);
      }
    }
  }

  /** @param {boolean} busy */
  setBusy(busy) {
    this.querySelector('[data-facets-region="results"]')?.setAttribute('aria-busy', String(busy));
  }

  /**
   * Replaces each region with the one in the new HTML. Focus returns to the field with the same id;
   * when that field is gone (a removed filter, a page link), it moves to the results heading.
   * Filter groups the shopper closed stay closed.
   * @param {string} html
   */
  swap(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const source = doc.getElementById(`shopify-section-${this.sectionId}`) ?? doc;
    const active = document.activeElement;
    const hadFocus = active instanceof HTMLElement && this.contains(active);
    const focusedId = hadFocus ? active.id : '';
    const closedGroups = [...this.querySelectorAll('details:not([open])')].map((details) => details.id);

    for (const region of this.querySelectorAll('[data-facets-region]')) {
      const name = region.getAttribute('data-facets-region') ?? '';
      const next = source.querySelector(`[data-facets-region="${CSS.escape(name)}"]`);
      if (next) region.innerHTML = next.innerHTML;
    }
    for (const id of closedGroups) {
      const details = id ? document.getElementById(id) : null;
      if (details instanceof HTMLDetailsElement) details.open = false;
    }
    if (!hadFocus) return;
    const target = (focusedId && document.getElementById(focusedId)) || this.querySelector('[data-facets-focus]');
    if (target instanceof HTMLElement) target.focus();
  }
}

if (!customElements.get('collection-facets')) customElements.define('collection-facets', CollectionFacets);
