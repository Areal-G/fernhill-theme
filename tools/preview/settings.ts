// Turns stored setting values (from a JSON template, a section group or settings_data.json) into
// the objects Liquid sees: an image_picker value becomes an image, a collection handle becomes the
// collection, and so on. Missing values fall back to the schema default, as in Shopify.
import { fontFromHandle } from './filters/fonts.ts';
import type { SettingDefinition } from './schema.ts';

export interface Resources {
  image: (file: string) => unknown;
  collection: (handle: string) => unknown;
  product: (handle: string) => unknown;
  blog: (handle: string) => unknown;
  article: (blogAndHandle: string) => unknown;
  page: (handle: string) => unknown;
  linklist: (handle: string) => unknown;
}

const TEXT_TYPES = new Set([
  'text',
  'textarea',
  'richtext',
  'inline_richtext',
  'html',
  'liquid',
  'color',
  'color_background',
  'text_alignment',
  'video_url',
]);
const DISPLAY_ONLY = new Set(['header', 'paragraph']);
const SHOP_IMAGE = /^shopify:\/\/shop_images\/([\w.-]+)$/;
const SHOPIFY_URL = /^shopify:\/\/(collections|products|pages|blogs)\/([\w/-]+)$/;

function fail(owner: string, id: string, message: string): never {
  throw new Error(`${owner}: setting "${id}" ${message}`);
}

function asString(value: unknown, owner: string, id: string): string {
  if (typeof value !== 'string') fail(owner, id, `should be a string, got ${JSON.stringify(value)}`);
  return value;
}

/** shopify://collections/workwear in a url setting becomes /collections/workwear, as on the storefront. */
export function storefrontUrl(value: string): string {
  const match = SHOPIFY_URL.exec(value);
  return match ? `/${match[1] ?? ''}/${match[2] ?? ''}` : value;
}

function resolveOne(definition: SettingDefinition, value: unknown, resources: Resources, owner: string): unknown {
  const id = definition.id ?? '';
  if (value === undefined || value === null || value === '') {
    if (definition.type === 'checkbox') return false;
    if (definition.type.endsWith('_list')) return [];
    return definition.type === 'number'
      ? null
      : TEXT_TYPES.has(definition.type) || definition.type === 'url'
        ? ''
        : null;
  }
  switch (definition.type) {
    case 'checkbox':
      if (typeof value !== 'boolean') fail(owner, id, 'should be true or false');
      return value;
    case 'number':
    case 'range':
      if (typeof value !== 'number') fail(owner, id, 'should be a number');
      return value;
    case 'select':
    case 'radio': {
      const text = asString(value, owner, id);
      if (!definition.options?.some((option) => option.value === text)) fail(owner, id, `has no option "${text}"`);
      return text;
    }
    case 'url':
      return storefrontUrl(asString(value, owner, id));
    case 'image_picker': {
      const file = SHOP_IMAGE.exec(asString(value, owner, id))?.[1];
      if (!file) fail(owner, id, 'should look like shopify://shop_images/hero.jpg');
      return resources.image(file);
    }
    case 'collection':
      return resources.collection(asString(value, owner, id));
    case 'product':
      return resources.product(asString(value, owner, id));
    case 'blog':
      return resources.blog(asString(value, owner, id));
    case 'article':
      return resources.article(asString(value, owner, id));
    case 'page':
      return resources.page(asString(value, owner, id));
    case 'link_list':
      return resources.linklist(asString(value, owner, id));
    case 'collection_list':
    case 'product_list': {
      if (!Array.isArray(value)) fail(owner, id, 'should be a list of handles');
      const lookup = definition.type === 'collection_list' ? resources.collection : resources.product;
      return value.map((handle) => lookup(asString(handle, owner, id)));
    }
    case 'font_picker':
      return fontFromHandle(asString(value, owner, id));
    default:
      if (TEXT_TYPES.has(definition.type)) return asString(value, owner, id);
      return fail(owner, id, `has a type the preview does not know: "${definition.type}"`);
  }
}

export function resolveSettings(
  definitions: SettingDefinition[],
  values: Record<string, unknown>,
  resources: Resources,
  owner: string,
): Record<string, unknown> {
  const known = new Set(definitions.flatMap((definition) => (definition.id ? [definition.id] : [])));
  for (const id of Object.keys(values)) {
    if (!known.has(id)) throw new Error(`${owner}: "${id}" is not a setting in the schema`);
  }
  const settings: Record<string, unknown> = {};
  for (const definition of definitions) {
    if (DISPLAY_ONLY.has(definition.type)) continue;
    if (!definition.id) throw new Error(`${owner}: a "${definition.type}" setting has no id`);
    const value = definition.id in values ? values[definition.id] : definition.default;
    settings[definition.id] = resolveOne(definition, value, resources, owner);
  }
  return settings;
}
