// Shopify formats money from integer cents with the shop's money format, e.g. "${{amount}}".
// Only the placeholders below exist in Shopify; anything else is a typo in the fixture.

export interface MoneyFormats {
  moneyFormat: string;
  moneyWithCurrencyFormat: string;
}

type Placeholder =
  'amount' | 'amount_no_decimals' | 'amount_with_comma_separator' | 'amount_no_decimals_with_comma_separator';

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/;

function isPlaceholder(name: string): name is Placeholder {
  return (
    name === 'amount' ||
    name === 'amount_no_decimals' ||
    name === 'amount_with_comma_separator' ||
    name === 'amount_no_decimals_with_comma_separator'
  );
}

function groupThousands(whole: string, separator: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

function formatAmount(cents: number, placeholder: Placeholder): string {
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const sign = negative ? '-' : '';
  switch (placeholder) {
    case 'amount': {
      const [whole = '0', fraction = '00'] = (absolute / 100).toFixed(2).split('.');
      return `${sign}${groupThousands(whole, ',')}.${fraction}`;
    }
    case 'amount_no_decimals':
      return `${sign}${groupThousands(Math.round(absolute / 100).toString(), ',')}`;
    case 'amount_with_comma_separator': {
      const [whole = '0', fraction = '00'] = (absolute / 100).toFixed(2).split('.');
      return `${sign}${groupThousands(whole, '.')},${fraction}`;
    }
    case 'amount_no_decimals_with_comma_separator':
      return `${sign}${groupThousands(Math.round(absolute / 100).toString(), '.')}`;
  }
}

function withoutDecimals(format: string): string {
  return format
    .replace(/\{\{\s*amount\s*\}\}/, '{{amount_no_decimals}}')
    .replace(/\{\{\s*amount_with_comma_separator\s*\}\}/, '{{amount_no_decimals_with_comma_separator}}');
}

export function toCents(value: unknown, filterName: string): number {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  throw new TypeError(`${filterName} expects an amount in cents, got ${JSON.stringify(value)}`);
}

export function formatMoney(cents: number, format: string): string {
  const match = PLACEHOLDER.exec(format);
  if (!match?.[1]) throw new Error(`Money format "${format}" has no {{ amount }} placeholder`);
  const name = match[1];
  if (!isPlaceholder(name)) throw new Error(`Money format "${format}" uses an unknown placeholder "${name}"`);
  return format.replace(PLACEHOLDER, formatAmount(cents, name));
}

export function moneyFilters(formats: MoneyFormats): Record<string, (value: unknown) => string> {
  return {
    money: (value) => formatMoney(toCents(value, 'money'), formats.moneyFormat),
    money_with_currency: (value) => formatMoney(toCents(value, 'money_with_currency'), formats.moneyWithCurrencyFormat),
    money_without_currency: (value) => formatMoney(toCents(value, 'money_without_currency'), '{{amount}}'),
    money_without_trailing_zeros: (value) => {
      const cents = toCents(value, 'money_without_trailing_zeros');
      return formatMoney(cents, cents % 100 === 0 ? withoutDecimals(formats.moneyFormat) : formats.moneyFormat);
    },
  };
}
