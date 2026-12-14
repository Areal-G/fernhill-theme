// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import '../../../assets/collection-tabs.js';

/** The markup the featured-collection section renders, with three collections. */
function mount() {
  const template = document.createElement('template');
  template.innerHTML = `
    <collection-tabs>
      <div role="tablist" aria-label="Best sellers">
        <button type="button" role="tab" id="t1" aria-selected="true" aria-controls="p1" tabindex="0">All</button>
        <button type="button" role="tab" id="t2" aria-selected="false" aria-controls="p2" tabindex="-1">Workwear</button>
        <button type="button" role="tab" id="t3" aria-selected="false" aria-controls="p3" tabindex="-1">Kitchen</button>
      </div>
      <div id="p1" role="tabpanel" aria-labelledby="t1"><a href="/a">A</a></div>
      <div id="p2" role="tabpanel" aria-labelledby="t2" hidden><a href="/b">B</a></div>
      <div id="p3" role="tabpanel" aria-labelledby="t3" hidden><a href="/c">C</a></div>
    </collection-tabs>`;
  document.body.replaceChildren(template.content.cloneNode(true));
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
  if (tabs.length !== 3 || panels.length !== 3) throw new Error('Fixture markup is incomplete');
  return { tabs, panels };
}

function press(target: Element, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

function state(tabs: HTMLElement[], panels: HTMLElement[]) {
  return {
    selected: tabs.map((tab) => tab.getAttribute('aria-selected')),
    tabIndex: tabs.map((tab) => tab.tabIndex),
    hidden: panels.map((panel) => panel.hidden),
  };
}

function tabAt(tabs: HTMLElement[], index: number): HTMLElement {
  const tab = tabs[index];
  if (!tab) throw new Error(`No tab ${String(index)}`);
  return tab;
}

describe('collection-tabs', () => {
  it('shows the panel of a clicked tab and hides the others', () => {
    const { tabs, panels } = mount();
    tabAt(tabs, 2).click();
    expect(state(tabs, panels)).toEqual({
      selected: ['false', 'false', 'true'],
      tabIndex: [-1, -1, 0],
      hidden: [true, true, false],
    });
  });

  it('ignores clicks outside the tabs', () => {
    const { tabs, panels } = mount();
    document.querySelector<HTMLAnchorElement>('#p1 a')?.click();
    expect(state(tabs, panels).selected).toEqual(['true', 'false', 'false']);
  });

  it('moves to the next tab with the right arrow, selects it and focuses it', () => {
    const { tabs, panels } = mount();
    tabAt(tabs, 0).focus();
    expect(press(tabAt(tabs, 0), 'ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[1]);
    expect(state(tabs, panels).hidden).toEqual([true, false, true]);
  });

  it('wraps from the last tab to the first and back with the arrows', () => {
    const { tabs } = mount();
    press(tabAt(tabs, 2), 'ArrowRight');
    expect(document.activeElement).toBe(tabs[0]);
    press(tabAt(tabs, 0), 'ArrowLeft');
    expect(document.activeElement).toBe(tabs[2]);
    expect(tabAt(tabs, 2).getAttribute('aria-selected')).toBe('true');
  });

  it('jumps to the first and last tab with Home and End', () => {
    const { tabs } = mount();
    press(tabAt(tabs, 1), 'End');
    expect(document.activeElement).toBe(tabs[2]);
    press(tabAt(tabs, 2), 'Home');
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('leaves other keys alone', () => {
    const { tabs, panels } = mount();
    expect(press(tabAt(tabs, 0), 'ArrowDown').defaultPrevented).toBe(false);
    expect(press(tabAt(tabs, 0), 'Enter').defaultPrevented).toBe(false);
    expect(state(tabs, panels).selected).toEqual(['true', 'false', 'false']);
  });

  it('ignores arrow keys pressed inside a panel', () => {
    const { tabs, panels } = mount();
    const link = document.querySelector('#p1 a');
    if (!link) throw new Error('No link');
    expect(press(link, 'ArrowRight').defaultPrevented).toBe(false);
    expect(state(tabs, panels).selected).toEqual(['true', 'false', 'false']);
  });

  it('stops listening once removed from the page', () => {
    const { tabs, panels } = mount();
    const element = document.querySelector('collection-tabs');
    element?.remove();
    tabAt(tabs, 1).click();
    expect(state(tabs, panels).selected).toEqual(['true', 'false', 'false']);
  });
});
