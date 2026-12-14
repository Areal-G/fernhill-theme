// Font objects for font_picker settings and the font_face, font_url and font_modify filters.
// Shopify serves its font library from its CDN; the preview serves the same families from
// @fontsource packages so pages render offline and look the same in every run.
import { Drop } from 'liquidjs';
import { splitArgs } from './args.ts';

export const FONT_ROUTE = '/fonts/';

interface CatalogEntry {
  family: string;
  fallbackFamilies: string;
  /** Folder inside node_modules/@fontsource-variable and the file prefix inside it. */
  packageName: string;
  file: (style: FontStyle) => string;
}

type FontStyle = 'normal' | 'italic';

export const FONT_CATALOG: Record<string, CatalogEntry> = {
  fraunces: {
    family: 'Fraunces',
    fallbackFamilies: 'serif',
    packageName: 'fraunces',
    file: (style) => `fraunces-latin-opsz-${style}.woff2`,
  },
  inter: {
    family: 'Inter',
    fallbackFamilies: 'sans-serif',
    packageName: 'inter',
    file: (style) => `inter-latin-wght-${style}.woff2`,
  },
};

const HANDLE = /^([a-z][a-z0-9_]*?)_([ni])([1-9])$/;

export class ShopFont extends Drop {
  readonly family: string;
  readonly fallback_families: string;
  readonly style: FontStyle;
  readonly weight: number;
  readonly system = false;

  constructor(
    readonly handle: string,
    private readonly entry: CatalogEntry,
  ) {
    super();
    const match = HANDLE.exec(handle);
    if (!match?.[2] || !match[3]) throw new Error(`"${handle}" is not a font handle like "inter_n4"`);
    this.family = entry.family;
    this.fallback_families = entry.fallbackFamilies;
    this.style = match[2] === 'i' ? 'italic' : 'normal';
    this.weight = Number(match[3]) * 100;
  }

  get url(): string {
    return `${FONT_ROUTE}${this.entry.packageName}/${this.entry.file(this.style)}`;
  }

  withVariant(style: FontStyle, weight: number): ShopFont {
    const base = this.handle.replace(/_[ni][1-9]$/, '');
    return new ShopFont(`${base}_${style === 'italic' ? 'i' : 'n'}${weight / 100}`, this.entry);
  }

  override valueOf(): string {
    return this.handle;
  }
}

export function fontFromHandle(handle: string): ShopFont {
  const match = HANDLE.exec(handle);
  const entry = match?.[1] ? FONT_CATALOG[match[1]] : undefined;
  if (!entry) {
    throw new Error(`Font "${handle}" is not in the preview font catalog (tools/preview/filters/fonts.ts)`);
  }
  return new ShopFont(handle, entry);
}

function requireFont(value: unknown, filter: string): ShopFont {
  if (!(value instanceof ShopFont))
    throw new TypeError(`${filter} expects a font setting, got ${JSON.stringify(value)}`);
  return value;
}

export function fontUrl(font: unknown): string {
  return requireFont(font, 'font_url').url;
}

export function fontFace(font: unknown, ...args: unknown[]): string {
  // Shopify returns nothing for a font_modify result that does not exist.
  if (font === null || font === undefined) return '';
  const shopFont = requireFont(font, 'font_face');
  const display = splitArgs(args).named.get('font_display');
  const lines = [
    `font-family: "${shopFont.family}";`,
    `font-weight: ${shopFont.weight};`,
    `font-style: ${shopFont.style};`,
    ...(typeof display === 'string' ? [`font-display: ${display};`] : []),
    `src: url("${shopFont.url}") format("woff2");`,
  ];
  return `@font-face {\n  ${lines.join('\n  ')}\n}`;
}

function modifiedWeight(current: number, value: string): number | undefined {
  if (value === 'normal') return 400;
  if (value === 'bold') return 700;
  if (value === 'lighter') return current - 100;
  if (value === 'bolder') return current + 100;
  const relative = /^([+-])(\d00)$/.exec(value);
  if (relative?.[1] && relative[2]) return current + (relative[1] === '+' ? 1 : -1) * Number(relative[2]);
  if (/^[1-9]00$/.test(value)) return Number(value);
  throw new Error(`font_modify weight "${value}" is not a weight Shopify accepts`);
}

export function fontModify(font: unknown, property: unknown, value: unknown): ShopFont | null {
  const shopFont = requireFont(font, 'font_modify');
  const text = String(value);
  if (property === 'style') {
    if (text !== 'normal' && text !== 'italic' && text !== 'oblique') throw new Error(`font_modify style "${text}"`);
    return shopFont.withVariant(text === 'normal' ? 'normal' : 'italic', shopFont.weight);
  }
  if (property === 'weight') {
    const weight = modifiedWeight(shopFont.weight, text);
    // Shopify returns nil when the family has no such weight.
    if (weight === undefined || weight < 100 || weight > 900) return null;
    return shopFont.withVariant(shopFont.style, weight);
  }
  throw new Error(`font_modify can change "style" or "weight", not ${JSON.stringify(property)}`);
}
