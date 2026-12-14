import { Drop } from 'liquidjs';

// liquidjs passes `name: value` filter arguments as [name, value] pairs after the positional ones.

export interface FilterArgs {
  positional: unknown[];
  named: Map<string, unknown>;
}

function isNamedPair(arg: unknown): arg is [string, unknown] {
  return Array.isArray(arg) && arg.length === 2 && typeof arg[0] === 'string';
}

export function splitArgs(args: readonly unknown[]): FilterArgs {
  const positional: unknown[] = [];
  const named = new Map<string, unknown>();
  for (const arg of args) {
    if (isNamedPair(arg)) named.set(arg[0], arg[1]);
    else positional.push(arg);
  }
  return { positional, named };
}

/** Converts a Liquid value to text the way Shopify prints it; objects without a text form are a template bug. */
export function liquidText(value: unknown): string {
  const printable = value instanceof Drop ? (value.valueOf() as unknown) : value;
  if (printable === undefined || printable === null) return '';
  if (typeof printable === 'string') return printable;
  if (typeof printable === 'number' || typeof printable === 'boolean') return String(printable);
  throw new TypeError(`Cannot print ${JSON.stringify(printable)} as text`);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Renders attributes in the given order, skipping undefined and false; true renders a bare attribute. */
export function htmlAttributes(attributes: [string, unknown][]): string {
  return attributes
    .flatMap(([name, value]) => {
      if (value === undefined || value === null || value === false) return [];
      if (value === true) return [` ${name}`];
      return [` ${name}="${escapeHtml(liquidText(value))}"`];
    })
    .join('');
}
