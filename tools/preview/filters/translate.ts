// The `t` filter: looks a key up in locales/en.default.json, picks a plural form from `count`
// and fills {{ placeholders }}. Shopify prints "translation missing" for an unknown key;
// the harness throws instead, so a missing key fails the render tests.
import { escapeHtml, splitArgs } from './args.ts';

export type Translations = Record<string, unknown>;

const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lookup(translations: Translations, key: string): unknown {
  let node: unknown = translations;
  for (const part of key.split('.')) {
    if (!isRecord(node)) return undefined;
    node = node[part];
  }
  return node;
}

function isPluralGroup(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => (PLURAL_FORMS as readonly string[]).includes(key));
}

function pluralForm(group: Record<string, unknown>, key: string, count: unknown): string {
  if (typeof count !== 'number') throw new Error(`Translation "${key}" has plural forms, so it needs a numeric count`);
  const form = count === 0 && 'zero' in group ? 'zero' : count === 1 ? 'one' : 'other';
  const text = group[form];
  if (typeof text !== 'string') throw new Error(`Translation "${key}" has no "${form}" form`);
  return text;
}

export function translate(translations: Translations, key: string, variables: Map<string, unknown>): string {
  const entry = lookup(translations, key);
  let text: string;
  if (typeof entry === 'string') text = entry;
  else if (isRecord(entry) && isPluralGroup(entry)) text = pluralForm(entry, key, variables.get('count'));
  else throw new Error(`Missing translation "${key}" in locales/en.default.json`);

  const isHtml = key.endsWith('_html');
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, name: string) => {
    if (!variables.has(name)) throw new Error(`Translation "${key}" needs a value for {{ ${name} }}`);
    const value = String(variables.get(name));
    return isHtml ? value : escapeHtml(value);
  });
}

export function translateFilter(translations: Translations) {
  return (key: unknown, ...args: unknown[]): string => {
    if (typeof key !== 'string') throw new TypeError(`t expects a translation key, got ${JSON.stringify(key)}`);
    return translate(translations, key, splitArgs(args).named);
  };
}
