import { describe, expect, it } from 'vitest';
import { translate } from '../../../tools/preview/filters/translate.ts';
import { render, testTranslations } from '../support/engine.ts';

const vars = (entries: Record<string, unknown> = {}) => new Map(Object.entries(entries));

describe('translate', () => {
  it('fills placeholders and escapes their values', () => {
    expect(translate(testTranslations, 'greeting', vars({ name: '<Ana>' }))).toBe('Hello &lt;Ana&gt;');
  });

  it('does not escape values in _html keys', () => {
    expect(translate(testTranslations, 'greeting_html', vars({ name: '<i>Ana</i>' }))).toBe('Hello <b><i>Ana</i></b>');
  });

  it('picks the plural form from count', () => {
    expect(translate(testTranslations, 'cart.count', vars({ count: 1 }))).toBe('1 item');
    expect(translate(testTranslations, 'cart.count', vars({ count: 0 }))).toBe('0 items');
    expect(translate(testTranslations, 'cart.count', vars({ count: 4 }))).toBe('4 items');
  });

  it('throws on a missing key instead of printing a placeholder', () => {
    expect(() => translate(testTranslations, 'cart.missing', vars())).toThrow('Missing translation "cart.missing"');
  });

  it('throws when a plural key gets no count', () => {
    expect(() => translate(testTranslations, 'cart.count', vars())).toThrow('needs a numeric count');
  });

  it('throws when a placeholder has no value', () => {
    expect(() => translate(testTranslations, 'greeting', vars())).toThrow('needs a value for {{ name }}');
  });

  it('works as the t filter with named arguments', async () => {
    await expect(render("{{ 'cart.count' | t: count: 2 }}")).resolves.toBe('2 items');
  });
});
