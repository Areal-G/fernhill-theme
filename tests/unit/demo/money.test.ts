import { describe, expect, it } from 'vitest';
import { formatMoney } from '../../../tools/demo/browser/money.js';
import * as preview from '../../../tools/preview/filters/money.ts';

const FORMATS = [
  '${{amount}}',
  '${{ amount }} USD',
  '{{amount_no_decimals}} kr',
  '€{{amount_with_comma_separator}}',
  '{{amount_no_decimals_with_comma_separator}} €',
];
const AMOUNTS = [0, 1, 5, 99, 100, 150, 1999, 8400, 17700, 123456, 100000000, -2550];

describe('demo money format', () => {
  it('formats every amount like the preview’s money filter', () => {
    for (const format of FORMATS) {
      for (const cents of AMOUNTS)
        expect(formatMoney(cents, format), `${format} ${String(cents)}`).toBe(preview.formatMoney(cents, format));
    }
  });

  it('refuses a format without an amount', () => {
    expect(() => formatMoney(100, '$')).toThrow(/placeholder/);
    expect(() => formatMoney(100, '{{price}}')).toThrow(/Unknown/);
  });
});
