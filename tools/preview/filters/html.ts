// URL and HTML-tag filters: asset_url, stylesheet_tag, preload_tag, link_to and handleize.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { htmlAttributes, liquidText, splitArgs } from './args.ts';

export const ASSET_ROUTE = '/assets/';

function requireString(value: unknown, filter: string): string {
  const text = liquidText(value);
  if (text === '') throw new TypeError(`${filter} expects a string, got ${JSON.stringify(value)}`);
  return text;
}

export function assetUrlFilter(assetsDir: string) {
  return (name: unknown): string => {
    const file = requireString(name, 'asset_url');
    if (file.includes('/') || file.includes('\\')) throw new Error(`asset_url takes a file name, got "${file}"`);
    if (!existsSync(path.join(assetsDir, file))) throw new Error(`asset_url: assets/${file} does not exist`);
    return `${ASSET_ROUTE}${file}`;
  };
}

export function stylesheetTag(url: unknown): string {
  return `<link${htmlAttributes([
    ['href', requireString(url, 'stylesheet_tag')],
    ['rel', 'stylesheet'],
    ['type', 'text/css'],
    ['media', 'all'],
  ])}>`;
}

export function preloadTag(url: unknown, ...args: unknown[]): string {
  const { named } = splitArgs(args);
  const as = named.get('as');
  if (typeof as !== 'string') throw new Error('preload_tag needs as: (for example as: "font")');
  return `<link${htmlAttributes([
    ['href', requireString(url, 'preload_tag')],
    ['rel', 'preload'],
    ...[...named.entries()],
  ])}>`;
}

export function linkTo(text: unknown, url: unknown, title?: unknown): string {
  return `<a${htmlAttributes([
    ['href', requireString(url, 'link_to')],
    ['title', title],
  ])}>${liquidText(text)}</a>`;
}

export function handleize(value: unknown): string {
  return liquidText(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
