// @ts-check

/**
 * Shopify's money formats, for prices the demo works out in the browser. The same rules as the preview's
 * money filter (tools/preview/filters/money.ts); a unit test runs both over the same amounts.
 */

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/;

/**
 * @param {string} whole
 * @param {string} separator
 */
function groupThousands(whole, separator) {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * @param {number} cents
 * @param {string} placeholder
 * @returns {string}
 */
function formatAmount(cents, placeholder) {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const [whole = '0', fraction = '00'] = (absolute / 100).toFixed(2).split('.');
  const rounded = Math.round(absolute / 100).toString();
  switch (placeholder) {
    case 'amount':
      return `${sign}${groupThousands(whole, ',')}.${fraction}`;
    case 'amount_no_decimals':
      return `${sign}${groupThousands(rounded, ',')}`;
    case 'amount_with_comma_separator':
      return `${sign}${groupThousands(whole, '.')},${fraction}`;
    case 'amount_no_decimals_with_comma_separator':
      return `${sign}${groupThousands(rounded, '.')}`;
    default:
      throw new Error(`Unknown money placeholder "${placeholder}"`);
  }
}

/**
 * @param {number} cents
 * @param {string} format - the shop's money format, e.g. "${{amount}}"
 * @returns {string}
 */
export function formatMoney(cents, format) {
  const name = PLACEHOLDER.exec(format)?.[1];
  if (!name) throw new Error(`Money format "${format}" has no {{ amount }} placeholder`);
  return format.replace(PLACEHOLDER, formatAmount(cents, name));
}
