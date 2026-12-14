import { describe, expect, it } from 'vitest';
import { formatMoney, moneyFilters, toCents } from '../../../tools/preview/filters/money.ts';

const usd = moneyFilters({ moneyFormat: '${{amount}}', moneyWithCurrencyFormat: '${{amount}} USD' });

describe('formatMoney', () => {
  it('formats cents with two decimals and thousands', () => {
    expect(formatMoney(4500, '${{amount}}')).toBe('$45.00');
    expect(formatMoney(123456789, '${{ amount }}')).toBe('$1,234,567.89');
  });

  it('rounds when the format has no decimals', () => {
    expect(formatMoney(4550, '${{amount_no_decimals}}')).toBe('$46');
  });

  it('supports comma decimal separators', () => {
    expect(formatMoney(123456, '{{amount_with_comma_separator}} €')).toBe('1.234,56 €');
    expect(formatMoney(123456, '{{amount_no_decimals_with_comma_separator}} kr')).toBe('1.235 kr');
  });

  it('keeps the sign of negative amounts', () => {
    expect(formatMoney(-10200, '${{amount}}')).toBe('$-102.00');
  });

  it('rejects formats without a known placeholder', () => {
    expect(() => formatMoney(100, '$')).toThrow(/no \{\{ amount \}\} placeholder/);
    expect(() => formatMoney(100, '{{amount_in_words}}')).toThrow(/unknown placeholder "amount_in_words"/);
  });
});

describe('toCents', () => {
  it('accepts integers and integer strings', () => {
    expect(toCents(4500, 'money')).toBe(4500);
    expect(toCents(' 4500 ', 'money')).toBe(4500);
  });

  it('names the filter when the input is not cents', () => {
    expect(() => toCents(45.5, 'money')).toThrow('money expects an amount in cents, got 45.5');
    expect(() => toCents(undefined, 'money')).toThrow('money expects an amount in cents');
    expect(() => toCents('$45', 'money')).toThrow('money expects an amount in cents, got "$45"');
  });
});

describe('money filters', () => {
  it('money uses the shop format', () => {
    expect(usd.money?.(4500)).toBe('$45.00');
  });

  it('money_with_currency uses the currency format', () => {
    expect(usd.money_with_currency?.(4500)).toBe('$45.00 USD');
  });

  it('money_without_currency drops the symbol', () => {
    expect(usd.money_without_currency?.(4500)).toBe('45.00');
  });

  it('money_without_trailing_zeros drops .00 only', () => {
    expect(usd.money_without_trailing_zeros?.(4500)).toBe('$45');
    expect(usd.money_without_trailing_zeros?.(4550)).toBe('$45.50');
  });

  it('money_without_trailing_zeros keeps comma formats in step', () => {
    const eur = moneyFilters({ moneyFormat: '{{amount_with_comma_separator}} €', moneyWithCurrencyFormat: '' });
    expect(eur.money_without_trailing_zeros?.(4500)).toBe('45 €');
  });
});
