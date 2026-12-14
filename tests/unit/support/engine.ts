import path from 'node:path';
import { createEngine, type Engine, type EngineOptions } from '../../../tools/preview/engine.ts';

export const MINI_THEME = path.join(import.meta.dirname, 'mini-theme');

export const testTranslations = {
  cart: { count: { one: '{{ count }} item', other: '{{ count }} items' } },
  greeting: 'Hello {{ name }}',
  greeting_html: 'Hello <b>{{ name }}</b>',
};

export function testEngine(overrides: Partial<EngineOptions> = {}): Engine {
  return createEngine({
    themeRoot: MINI_THEME,
    translations: testTranslations,
    money: { moneyFormat: '${{amount}}', moneyWithCurrencyFormat: '${{amount}} USD' },
    request: { path: '/collections/workwear', query: new URLSearchParams() },
    forms: {},
    globals: {},
    host: {
      renderStaticSection: (type) => Promise.resolve(`[section ${type}]`),
      renderGroup: (name) => Promise.resolve(`[group ${name}]`),
      renderAppBlock: (block: unknown) =>
        typeof block === 'object' && block !== null && 'app' in block ? Promise.resolve('[app block]') : undefined,
    },
    ...overrides,
  });
}

export async function render(template: string, scope: Record<string, unknown> = {}, engine = testEngine()) {
  return engine.liquid.parseAndRender(template, scope) as Promise<string>;
}
