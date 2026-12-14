// A liquidjs engine set up like Shopify's: snippets resolve from snippets/, and the Shopify-only
// tags and filters the theme uses come from the shims in filters/ and tags/.
// Unknown filters throw, so a filter the harness lacks fails loudly instead of printing nothing.
import path from 'node:path';
import { Liquid, type FilterImplOptions } from 'liquidjs';
import { handleize, assetUrlFilter, linkTo, preloadTag, stylesheetTag } from './filters/html.ts';
import { fontFace, fontModify, fontUrl } from './filters/fonts.ts';
import { imageTag, imageUrl } from './filters/images.ts';
import { moneyFilters, type MoneyFormats } from './filters/money.ts';
import { translateFilter, type Translations } from './filters/translate.ts';
import { Bundles, bundleTag, SilentRawTag, StyleTag } from './tags/blocks.ts';
import { formTag, type FormState } from './tags/form.ts';
import { paginateTag, type PaginationRequest } from './tags/paginate.ts';
import { renderTag, sectionTag, sectionsTag, type SectionHost } from './tags/sections.ts';

export interface EngineOptions {
  themeRoot: string;
  translations: Translations;
  money: MoneyFormats;
  request: PaginationRequest;
  forms: Record<string, FormState>;
  globals: Record<string, unknown>;
  host: SectionHost;
}

export interface Engine {
  liquid: Liquid;
  bundles: Bundles;
}

/**
 * liquidjs looks up a variable that no scope defines on the globals object, and reads `size`, `first`
 * and `last` of an object as its key count and its first and last entries. A snippet's unset optional
 * `size` argument then printed the number of globals instead of nothing, as Shopify does. Defining the
 * three names as nil on the globals keeps a snippet's scope to its own arguments.
 */
const UNSET_LOOKUP_NAMES = { size: undefined, first: undefined, last: undefined };

export function createEngine(options: EngineOptions): Engine {
  const bundles = new Bundles();
  const liquid = new Liquid({
    root: [options.themeRoot],
    partials: [path.join(options.themeRoot, 'snippets')],
    extname: '.liquid',
    strictFilters: true,
    ownPropertyOnly: false,
    globals: { ...options.globals, ...UNSET_LOOKUP_NAMES },
  });

  const filters: Record<string, FilterImplOptions> = {
    ...moneyFilters(options.money),
    t: translateFilter(options.translations),
    asset_url: assetUrlFilter(path.join(options.themeRoot, 'assets')),
    stylesheet_tag: stylesheetTag,
    preload_tag: preloadTag,
    link_to: linkTo,
    handleize,
    handle: handleize,
    image_url: imageUrl,
    image_tag: imageTag,
    font_face: fontFace,
    font_url: fontUrl,
    font_modify: fontModify,
  };
  for (const [name, filter] of Object.entries(filters)) liquid.registerFilter(name, filter);

  liquid.registerTag('schema', SilentRawTag);
  liquid.registerTag('doc', SilentRawTag);
  liquid.registerTag('style', StyleTag);
  liquid.registerTag('javascript', bundleTag('scripts', bundles));
  liquid.registerTag('stylesheet', bundleTag('styles', bundles));
  liquid.registerTag('form', formTag(options.forms));
  liquid.registerTag('paginate', paginateTag(options.request));
  liquid.registerTag('section', sectionTag(options.host));
  liquid.registerTag('sections', sectionsTag(options.host));
  liquid.registerTag('render', renderTag(options.host));

  return { liquid, bundles };
}
