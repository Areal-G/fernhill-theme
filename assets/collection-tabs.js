// @ts-check

/**
 * Switches the featured products between collections with the WAI-ARIA tabs pattern: arrow keys,
 * Home and End move between tabs and show their panel at once, and only the selected tab sits in
 * the Tab order. The section renders the first panel shown and the others hidden, and its CSS keeps
 * the tab list out of sight until this element is defined, so without JavaScript the first
 * collection shows with no tabs that do nothing.
 */
class CollectionTabs extends HTMLElement {
  connectedCallback() {
    this.addEventListener('click', this.onClick);
    this.addEventListener('keydown', this.onKeyDown);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
    this.removeEventListener('keydown', this.onKeyDown);
  }

  tabs() {
    return /** @type {HTMLElement[]} */ ([...this.querySelectorAll('[role="tab"]')]);
  }

  panels() {
    return /** @type {HTMLElement[]} */ ([...this.querySelectorAll('[role="tabpanel"]')]);
  }

  /** @param {MouseEvent} event */
  onClick = (event) => {
    const tab = event.target instanceof Element ? event.target.closest('[role="tab"]') : null;
    if (tab instanceof HTMLElement && this.contains(tab)) this.select(tab);
  };

  /** @param {KeyboardEvent} event */
  onKeyDown = (event) => {
    const tabs = this.tabs();
    const current = tabs.findIndex((tab) => tab === event.target);
    if (current === -1) return;
    const next = this.targetIndex(event.key, current, tabs.length);
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    this.select(tab);
    tab.focus();
  };

  /**
   * The tab a key moves to, wrapping at both ends, or null for keys the tabs leave alone.
   * @param {string} key
   * @param {number} current
   * @param {number} count
   * @returns {number | null}
   */
  targetIndex(key, current, count) {
    switch (key) {
      case 'ArrowRight':
        return (current + 1) % count;
      case 'ArrowLeft':
        return (current - 1 + count) % count;
      case 'Home':
        return 0;
      case 'End':
        return count - 1;
      default:
        return null;
    }
  }

  /** @param {HTMLElement} selectedTab */
  select(selectedTab) {
    const panels = this.panels();
    for (const tab of this.tabs()) {
      const selected = tab === selectedTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = panels.find((candidate) => candidate.id === tab.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    }
  }
}

if (!customElements.get('collection-tabs')) customElements.define('collection-tabs', CollectionTabs);
