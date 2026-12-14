// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { nextIndex } from '../../../assets/media-gallery.js';
import { mount } from './support/mount.ts';

function gallery(count = 4) {
  const items = Array.from({ length: count }, (_, index) => index);
  const root = mount(`
    <media-gallery>
      <div data-gallery-track>${items.map(() => '<div data-gallery-slide></div>').join('')}</div>
      <div>${items.map(() => '<span data-gallery-dot></span>').join('')}</div>
      <ul>${items.map((i) => `<li><button type="button" data-gallery-thumb>Photo ${String(i + 1)}</button></li>`).join('')}</ul>
    </media-gallery>`);
  const track = root.querySelector<HTMLElement>('[data-gallery-track]');
  if (!track) throw new Error('Fixture markup is incomplete');
  const scrollTo = vi.fn();
  track.scrollTo = scrollTo;
  const thumbs = [...root.querySelectorAll<HTMLButtonElement>('[data-gallery-thumb]')];
  const dots = [...root.querySelectorAll('[data-gallery-dot]')];
  const current = () => thumbs.findIndex((thumb) => thumb.getAttribute('aria-current') === 'true');
  return { track, thumbs, dots, scrollTo, current };
}

function press(target: Element, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('nextIndex', () => {
  it('wraps around with the arrows and jumps with Home and End', () => {
    expect(nextIndex('ArrowRight', 3, 4)).toBe(0);
    expect(nextIndex('ArrowLeft', 0, 4)).toBe(3);
    expect(nextIndex('ArrowDown', 1, 4)).toBe(2);
    expect(nextIndex('ArrowUp', 1, 4)).toBe(0);
    expect(nextIndex('Home', 2, 4)).toBe(0);
    expect(nextIndex('End', 0, 4)).toBe(3);
    expect(nextIndex('Enter', 0, 4)).toBeNull();
  });
});

describe('media-gallery', () => {
  it('starts on the first photo with one tab stop in the thumbnails', () => {
    const { thumbs, dots, current } = gallery();
    expect(current()).toBe(0);
    expect(thumbs.map((thumb) => thumb.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(dots[0]?.classList.contains('is-current')).toBe(true);
  });

  it('shows the photo for a clicked thumbnail', () => {
    const { thumbs, dots, scrollTo, current } = gallery();
    thumbs[2]?.click();
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
    expect(current()).toBe(2);
    expect(dots[2]?.classList.contains('is-current')).toBe(true);
    expect(dots[0]?.classList.contains('is-current')).toBe(false);
  });

  it('moves between thumbnails with the arrow keys and shows each photo', () => {
    const { thumbs, current } = gallery();
    thumbs[0]?.focus();
    const event = press(thumbs[0] ?? document.body, 'ArrowRight');
    expect(event.defaultPrevented).toBe(true);
    expect(current()).toBe(1);
    expect(document.activeElement).toBe(thumbs[1]);
    expect(thumbs[1]?.tabIndex).toBe(0);

    press(thumbs[1] ?? document.body, 'End');
    expect(current()).toBe(3);
    press(thumbs[3] ?? document.body, 'ArrowRight');
    expect(current()).toBe(0);
  });

  it('leaves other keys alone', () => {
    const { thumbs, current } = gallery();
    const event = press(thumbs[0] ?? document.body, 'Tab');
    expect(event.defaultPrevented).toBe(false);
    expect(current()).toBe(0);
  });

  it('follows a swipe once the track stops scrolling', () => {
    const { track, current, dots } = gallery();
    Object.defineProperty(track, 'clientWidth', { value: 390 });
    track.scrollLeft = 780;
    track.dispatchEvent(new Event('scrollend'));
    expect(current()).toBe(2);
    expect(dots[2]?.classList.contains('is-current')).toBe(true);
  });

  it('jumps without animation when the shopper asks for reduced motion', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { thumbs, scrollTo } = gallery();
    thumbs[1]?.click();
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'auto' });
    matchMedia.mockRestore();
  });
});
