import { expect, test } from '@playwright/test';
import { previewRoutes, routeUrl } from './helpers/routes.ts';

/** Google's "good" Cumulative Layout Shift is 0.1; a page that shifts at all on load has a bug. */
const MAX_SHIFT = 0.01;

/** How close to a web font arriving a shift counts as that font's swap. */
const FONT_SWAP_WINDOW_MS = 100;

// Notes when each batch of web fonts finishes loading. The theme preloads its fonts with
// font-display: swap, so on a busy test machine a font can still land after the first paint and
// rewrap a heading; that is the browser's font swap, not the theme's layout, and is left out.
const WATCH_FONTS = `window.fontLoads = [];
document.fonts.addEventListener('loadingdone', () => window.fontLoads.push(performance.now()));`;

// The page's other layout shifts, summed, and what moved in each. A string, because the test code
// has no DOM types.
const SHIFTS = `new Promise((resolve) => {
  let total = 0;
  const moved = [];
  const nearFontLoad = (time) => window.fontLoads.some((loaded) => Math.abs(time - loaded) < ${FONT_SWAP_WINDOW_MS});
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput || nearFontLoad(entry.startTime)) continue;
      total += entry.value;
      for (const source of entry.sources) {
        const node = source.node;
        const name = node instanceof Element ? node.tagName.toLowerCase() + '.' + [...node.classList].join('.') : String(node?.nodeName);
        moved.push(name + ' ' + Math.round(source.previousRect.y) + '->' + Math.round(source.currentRect.y) + ' at ' + Math.round(entry.startTime) + 'ms');
      }
    }
  }).observe({ type: 'layout-shift', buffered: true });
  setTimeout(() => resolve({ total, moved: [...moved, 'fonts at ' + window.fontLoads.map(Math.round).join(' ')] }), 100);
})`;

interface Shifts {
  total: number;
  moved: string[];
}

// Every page, after its fonts load and its scripts start: sized image frames and layout that does
// not wait for scripts keep the content still.
for (const route of previewRoutes) {
  test(`${route.name} does not shift while it loads`, async ({ page }) => {
    await page.addInitScript(WATCH_FONTS);
    await page.goto(routeUrl(route));
    await page.evaluate('document.fonts.ready.then(() => true)');
    await page.waitForFunction('document.readyState === "complete"');
    const shifts = await page.evaluate<Shifts>(SHIFTS);
    expect(shifts.total, `moved: ${shifts.moved.join(', ')}`).toBeLessThan(MAX_SHIFT);
  });
}
