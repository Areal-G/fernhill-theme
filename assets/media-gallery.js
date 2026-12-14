// @ts-check

/**
 * The product photos: a scroll-snap track that phones swipe through (with dots), and thumbnails
 * that switch the photo on larger screens. The thumbnails form one tab stop; the arrow keys, Home
 * and End move between them and show the photo they name. Without JavaScript the track still
 * scrolls and snaps; the thumbnails and dots stay hidden.
 */

/**
 * @param {string} key
 * @param {number} index - the focused thumbnail
 * @param {number} count
 * @returns {number | null} the thumbnail to move to, or null for keys the switcher ignores
 */
export function nextIndex(key, index, count) {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export class MediaGallery extends HTMLElement {
  current = 0;

  /** @type {HTMLElement | null} */
  track = null;

  connectedCallback() {
    this.track = this.querySelector('[data-gallery-track]');
    // scrollend rather than scroll, so a smooth jump from the first photo to the last does not mark each one between.
    this.track?.addEventListener('scrollend', this.onScroll);
    for (const thumb of this.thumbs) {
      thumb.addEventListener('click', this.onThumbClick);
      thumb.addEventListener('keydown', this.onThumbKeydown);
    }
    this.mark(0);
  }

  disconnectedCallback() {
    this.track?.removeEventListener('scrollend', this.onScroll);
    for (const thumb of this.thumbs) {
      thumb.removeEventListener('click', this.onThumbClick);
      thumb.removeEventListener('keydown', this.onThumbKeydown);
    }
  }

  /** @returns {HTMLElement[]} */
  get slides() {
    return [...this.querySelectorAll('[data-gallery-slide]')].filter((slide) => slide instanceof HTMLElement);
  }

  /** @returns {HTMLButtonElement[]} */
  get thumbs() {
    return [...this.querySelectorAll('[data-gallery-thumb]')].filter((thumb) => thumb instanceof HTMLButtonElement);
  }

  /** @param {MouseEvent} event */
  onThumbClick = (event) => {
    const index = this.thumbs.indexOf(/** @type {HTMLButtonElement} */ (event.currentTarget));
    if (index !== -1) this.show(index);
  };

  /** @param {KeyboardEvent} event */
  onThumbKeydown = (event) => {
    const thumbs = this.thumbs;
    const from = thumbs.indexOf(/** @type {HTMLButtonElement} */ (event.currentTarget));
    const to = nextIndex(event.key, from, thumbs.length);
    if (from === -1 || to === null) return;
    event.preventDefault();
    this.show(to);
    thumbs[to]?.focus();
  };

  onScroll = () => {
    if (!this.track || this.track.clientWidth === 0) return;
    const index = Math.round(this.track.scrollLeft / this.track.clientWidth);
    if (index !== this.current) this.mark(index);
  };

  /** @param {number} index */
  show(index) {
    const slide = this.slides[index];
    if (!slide || !this.track) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.track.scrollTo({ left: slide.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
    this.mark(index);
  }

  /**
   * Moves the current marker, on the thumbnail and the dot, without scrolling.
   * @param {number} index
   */
  mark(index) {
    this.current = index;
    this.thumbs.forEach((thumb, position) => {
      const isCurrent = position === index;
      thumb.setAttribute('aria-current', String(isCurrent));
      thumb.tabIndex = isCurrent ? 0 : -1;
    });
    this.querySelectorAll('[data-gallery-dot]').forEach((dot, position) => {
      dot.classList.toggle('is-current', position === index);
    });
  }
}

if (!customElements.get('media-gallery')) customElements.define('media-gallery', MediaGallery);
