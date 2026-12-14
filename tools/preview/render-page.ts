// Renders one route the way Shopify would: the JSON template's sections in order, wrapped in the
// layout, with the header and footer groups. App blocks and the app embed come from the stubs in
// app-stubs/, which exist only in the preview.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Context } from 'liquidjs';
import { z } from 'zod';
import { buildStore, type Store } from './drops/store.ts';
import { createEngine, type Engine } from './engine.ts';
import type { Fixtures } from './fixtures/load.ts';
import type { Translations } from './filters/translate.ts';
import type { Route } from './routes/types.ts';
import { parseThemeJson, readSchema, type SectionSchema } from './schema.ts';
import { resolveSettings, type Resources } from './settings.ts';

export const APP_STUBS_DIR = path.join(import.meta.dirname, 'app-stubs');
export const HARNESS_ROUTE = '/harness/';

/** App embeds the Staff Store app would enable, and the header slot each one fills. */
export const APP_EMBEDS = [{ stub: 'allowance-pill', slot: 'header' }] as const;

const blockData = z.strictObject({
  type: z.string(),
  settings: z.record(z.string(), z.unknown()).default({}),
  disabled: z.boolean().default(false),
});

const sectionData = z.strictObject({
  type: z.string(),
  settings: z.record(z.string(), z.unknown()).default({}),
  blocks: z.record(z.string(), blockData).default({}),
  block_order: z.array(z.string()).optional(),
  disabled: z.boolean().default(false),
  custom_css: z.array(z.string()).optional(),
});

const templateData = z.strictObject({
  layout: z.union([z.string(), z.literal(false)]).optional(),
  sections: z.record(z.string(), sectionData),
  order: z.array(z.string()),
});

const groupData = z.strictObject({
  type: z.string(),
  name: z.string(),
  sections: z.record(z.string(), sectionData),
  order: z.array(z.string()),
});

const settingsData = z.object({
  current: z.union([z.string(), z.record(z.string(), z.unknown())]),
  presets: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});

type SectionData = z.infer<typeof sectionData>;

export interface Theme {
  root: string;
  translations: Translations;
}

const APP_BLOCK_TYPE = /^shopify:\/\/apps\/([\w-]+)\/blocks\/([\w-]+)\/[\w-]+$/;

interface AppBlockRef {
  stub: string;
}

function readJson<T>(file: string, schema: z.ZodType<T>, label: string): T {
  const result = schema.safeParse(parseThemeJson(readFileSync(file, 'utf8'), label));
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${label}: ${issue ? `${issue.path.join('.')}: ${issue.message}` : 'invalid'}`);
  }
  return result.data;
}

function templateInfo(template: string) {
  const slash = template.indexOf('/');
  const directory = slash === -1 ? null : template.slice(0, slash);
  const [name = '', suffix = null] = template.slice(slash + 1).split('.', 2);
  return { name, suffix, directory };
}

function routeQuery(route: Route): URLSearchParams {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
  }
  return query;
}

function resourcesFor(store: Store): Resources {
  const find = <T>(map: Map<string, T>, handle: string, kind: string): T => {
    const value = map.get(handle);
    if (value === undefined) throw new Error(`No ${kind} "${handle}" in the fixtures`);
    return value;
  };
  return {
    image: (file) => store.images.create({ file, alt: '', focal_point: '50% 50%' }),
    collection: (handle) => find(store.collections, handle, 'collection'),
    product: (handle) => find(store.products, handle, 'product'),
    blog: (handle) => find(store.blogs, handle, 'blog'),
    article: (value) => {
      const [blogHandle = '', articleHandle = ''] = value.split('/');
      const article = find(store.blogs, blogHandle, 'blog').articles.find((item) => item.handle === articleHandle);
      if (!article) throw new Error(`No article "${value}" in the fixtures`);
      return article;
    },
    page: (handle) => find(store.pages, handle, 'page'),
    linklist: (handle) => {
      const list = store.linklists[handle];
      if (!list) throw new Error(`No menu "${handle}" in fixtures/menus.json`);
      return list;
    },
  };
}

class PageRenderer {
  private readonly appBlocks = new WeakMap<object, AppBlockRef>();
  private sectionIndex = 0;
  readonly engine: Engine;
  /** Every section rendered so far, by id, wrapper included: what the Section Rendering API returns. */
  readonly sections = new Map<string, string>();

  constructor(
    private readonly theme: Theme,
    private readonly resources: Resources,
    private readonly appScope: Record<string, unknown>,
    options: Omit<Parameters<typeof createEngine>[0], 'host' | 'themeRoot' | 'translations'>,
  ) {
    this.engine = createEngine({
      ...options,
      themeRoot: theme.root,
      translations: theme.translations,
      host: {
        renderStaticSection: (type) => this.renderSection(type, type, { settings: {}, blocks: {} }),
        renderGroup: (name) => this.renderGroup(name),
        renderAppBlock: (block, ctx) => this.renderAppBlock(block, ctx),
      },
    });
  }

  private schemaOf(type: string): { schema: SectionSchema; file: string } {
    const file = `sections/${type}.liquid`;
    const fullPath = path.join(this.theme.root, file);
    if (!existsSync(fullPath)) throw new Error(`${file} does not exist`);
    return { schema: readSchema(readFileSync(fullPath, 'utf8'), file), file };
  }

  private buildBlocks(schema: SectionSchema, data: Pick<SectionData, 'blocks' | 'block_order'>, file: string) {
    const order = data.block_order ?? Object.keys(data.blocks);
    const blocks = order.flatMap((id) => {
      const block = data.blocks[id];
      if (!block) throw new Error(`${file}: block_order names a missing block "${id}"`);
      if (block.disabled) return [];
      const appMatch = APP_BLOCK_TYPE.exec(block.type);
      if (appMatch?.[2]) {
        if (!schema.blocks.some((definition) => definition.type === '@app')) {
          throw new Error(`${file} does not accept app blocks: add { "type": "@app" } to its schema blocks`);
        }
        const appBlock = { id, type: '@app', settings: block.settings, shopify_attributes: '' };
        this.appBlocks.set(appBlock, { stub: appMatch[2] });
        return [appBlock];
      }
      const definition = schema.blocks.find((candidate) => candidate.type === block.type);
      if (!definition) throw new Error(`${file}: block type "${block.type}" is not in the schema`);
      const settings = resolveSettings(definition.settings, block.settings, this.resources, `${file} block ${id}`);
      return [{ id, type: block.type, settings, shopify_attributes: '' }];
    });
    if (schema.max_blocks !== undefined && blocks.length > schema.max_blocks) {
      throw new Error(`${file} allows ${schema.max_blocks} blocks, got ${blocks.length}`);
    }
    for (const definition of schema.blocks) {
      const count = blocks.filter((block) => block.type === definition.type).length;
      if (definition.limit !== undefined && count > definition.limit) {
        throw new Error(`${file} allows ${definition.limit} "${definition.type}" blocks, got ${count}`);
      }
    }
    return blocks;
  }

  async renderSection(
    id: string,
    type: string,
    data: Pick<SectionData, 'settings' | 'blocks' | 'block_order'>,
    groupClass?: string,
  ): Promise<string> {
    const { schema, file } = this.schemaOf(type);
    this.sectionIndex += 1;
    const section = {
      id,
      settings: resolveSettings(schema.settings, data.settings, this.resources, file),
      blocks: this.buildBlocks(schema, data, file),
      index: this.sectionIndex,
    };
    const html = (await this.engine.liquid.renderFile(`sections/${type}`, { section })) as string;
    const tag = schema.tag ?? 'div';
    const classes = ['shopify-section', groupClass, schema.class].filter(Boolean).join(' ');
    const wrapped = `<${tag} id="shopify-section-${id}" class="${classes}">${html}</${tag}>`;
    this.sections.set(id, wrapped);
    return wrapped;
  }

  async renderGroup(name: string): Promise<string> {
    const file = `sections/${name}.json`;
    const fullPath = path.join(this.theme.root, file);
    if (!existsSync(fullPath)) throw new Error(`${file} does not exist`);
    const group = readJson(fullPath, groupData, file);
    const parts: string[] = [];
    for (const key of group.order) {
      const data = group.sections[key];
      if (!data) throw new Error(`${file}: order names a missing section "${key}"`);
      if (data.disabled) continue;
      parts.push(
        await this.renderSection(`sections--${name}__${key}`, data.type, data, `shopify-section-group-${name}`),
      );
    }
    return `<!-- BEGIN sections: ${name} -->${parts.join('')}<!-- END sections: ${name} -->`;
  }

  async renderTemplate(template: string): Promise<{ html: string; layout: string | false }> {
    const file = `templates/${template}.json`;
    const fullPath = path.join(this.theme.root, file);
    if (!existsSync(fullPath)) throw new Error(`${file} does not exist`);
    const data = readJson(fullPath, templateData, file);
    const templateId = template.replace(/[/.]/g, '-');
    const parts: string[] = [];
    for (const key of data.order) {
      const section = data.sections[key];
      if (!section) throw new Error(`${file}: order names a missing section "${key}"`);
      if (section.disabled) continue;
      parts.push(await this.renderSection(`template--${templateId}__${key}`, section.type, section));
    }
    return { html: parts.join(''), layout: data.layout ?? 'theme' };
  }

  async renderStub(stub: string, scope: Record<string, unknown>): Promise<string> {
    const file = path.join(APP_STUBS_DIR, `${stub}.liquid`);
    if (!existsSync(file)) throw new Error(`No app stub for "${stub}": add tools/preview/app-stubs/${stub}.liquid`);
    const html = (await this.engine.liquid.parseAndRender(readFileSync(file, 'utf8'), {
      ...this.appScope,
      ...scope,
    })) as string;
    return html.trim();
  }

  renderAppBlock(block: unknown, ctx: Context): Promise<string> | undefined {
    if (typeof block !== 'object' || block === null) return undefined;
    const ref = this.appBlocks.get(block);
    if (!ref) return undefined;
    const pageObjects = Object.fromEntries(
      ['product', 'cart', 'customer', 'collection'].map((name) => [name, ctx.getSync([name])]),
    );
    return this.renderStub(ref.stub, { ...pageObjects, block }).then((html) => {
      const id = (block as { id?: unknown }).id;
      return `<div id="shopify-block-${String(id)}" class="shopify-block shopify-app-block">${html}</div>`;
    });
  }
}

const CONTENT_FOR_HEADER =
  '<script>window.Shopify = { shop: "fernhill-supply.myshopify.com", locale: "en", currency: { active: "USD", rate: "1.0" }, routes: { root: "/" }, designMode: false };</script>';

export const ROUTES = {
  root_url: '/',
  account_url: '/account',
  account_login_url: '/account/login',
  account_logout_url: '/account/logout',
  account_register_url: '/account/register',
  account_addresses_url: '/account/addresses',
  account_recover_url: '/account/recover',
  collections_url: '/collections',
  all_products_collection_url: '/collections/all',
  search_url: '/search',
  predictive_search_url: '/search/suggest',
  cart_url: '/cart',
  cart_add_url: '/cart/add',
  cart_change_url: '/cart/change',
  cart_clear_url: '/cart/clear',
  cart_update_url: '/cart/update',
  product_recommendations_url: '/recommendations/products',
};

function themeSettings(theme: Theme, resources: Resources): Record<string, unknown> {
  const schemaFile = path.join(theme.root, 'config/settings_schema.json');
  const groups = z
    .array(z.object({ settings: z.array(z.object({ type: z.string() }).loose()).optional() }).loose())
    .parse(JSON.parse(readFileSync(schemaFile, 'utf8')));
  const data = readJson(path.join(theme.root, 'config/settings_data.json'), settingsData, 'config/settings_data.json');
  const values = typeof data.current === 'string' ? (data.presets[data.current] ?? {}) : data.current;
  const definitions = groups.flatMap((group) => group.settings ?? []);
  return resolveSettings(definitions, values, resources, 'config/settings_data.json');
}

function pageObjects(route: Route, store: Store) {
  const pick = <T>(map: Map<string, T>, handle: string | undefined, kind: string): T | undefined => {
    if (handle === undefined) return undefined;
    const value = map.get(handle);
    if (value === undefined) throw new Error(`Route ${route.name}: no ${kind} "${handle}" in the fixtures`);
    return value;
  };
  let product = pick(store.products, route.product, 'product');
  if (product && route.variant) {
    const variant = product.variants.find((candidate) => candidate.title === route.variant);
    if (!variant) throw new Error(`Route ${route.name}: ${product.handle} has no variant "${route.variant}"`);
    product = store.productWithVariant(product.handle, variant.id);
  }
  const [blogHandle, articleHandle] = route.article?.split('/') ?? [];
  const blog = pick(store.blogs, route.blog ?? blogHandle, 'blog');
  const article = articleHandle ? blog?.articles.find((item) => item.handle === articleHandle) : undefined;
  if (articleHandle && !article) throw new Error(`Route ${route.name}: no article "${route.article ?? ''}"`);
  return {
    product,
    collection: pick(store.collections, route.collection, 'collection'),
    page: pick(store.pages, route.page, 'page'),
    blog,
    article,
    search: route.search === undefined ? undefined : store.search(route.search),
  };
}

function injectBeforeClosing(html: string, tag: 'head' | 'body', content: string): string {
  const index = html.lastIndexOf(`</${tag}>`);
  return index === -1 ? html : `${html.slice(0, index)}${content}${html.slice(index)}`;
}

function fillSlot(html: string, slot: string, content: string): string {
  const pattern = new RegExp(`(<(\\w+)[^>]*\\sdata-app-slot="${slot}"[^>]*>)(</\\2>)`);
  return html.replace(pattern, (_match, open: string, _tag: string, close: string) => `${open}${content}${close}`);
}

function pageRenderer(route: Route, fixtures: Fixtures, theme: Theme): PageRenderer {
  const query = routeQuery(route);
  const store = buildStore(fixtures, { path: route.path, query });
  const resources = resourcesFor(store);
  const objects = pageObjects(route, store);
  if (objects.product && route.variant) {
    query.set('variant', String(objects.product.selected_variant?.id ?? ''));
  }
  const queryString = query.toString();
  const customer = store.customer(route.customer ?? null);
  const order = route.order === undefined ? undefined : customer?.orders.find((item) => item.name === route.order);
  if (route.order !== undefined && !order) {
    throw new Error(`Route ${route.name}: the customer has no order "${route.order}"`);
  }
  const settings = themeSettings(theme, resources);
  const title =
    route.title ??
    objects.article?.title ??
    objects.product?.title ??
    objects.collection?.title ??
    objects.page?.title ??
    store.shop.name;

  const globals: Record<string, unknown> = {
    shop: store.shop,
    settings,
    routes: ROUTES,
    request: {
      path: route.path,
      host: store.shop.domain,
      origin: store.shop.url,
      page_type: templateInfo(route.template).name,
      design_mode: false,
      visual_preview_mode: false,
      locale: { iso_code: 'en', primary: true, root_url: '/', name: 'English', endonym_name: 'English' },
    },
    template: templateInfo(route.template),
    page_title: title,
    page_description: objects.product?.description.replace(/<[^>]+>/g, '') ?? store.shop.description,
    canonical_url: `${store.shop.url}${route.path}`,
    handle: route.product ?? route.collection ?? route.page ?? '',
    current_page: Number(query.get('page') ?? '1') || 1,
    content_for_header: CONTENT_FOR_HEADER,
    cart: store.cart(route.cart ?? 'default'),
    customer,
    linklists: store.linklists,
    collections: Object.fromEntries(store.collections),
    all_products: Object.fromEntries(store.products),
    blogs: Object.fromEntries(store.blogs),
    pages: Object.fromEntries(store.pages),
    localization: {
      country: { iso_code: 'US', name: 'United States', currency: { iso_code: 'USD', symbol: '$' } },
      language: { iso_code: 'en', name: 'English' },
      available_countries: [],
      available_languages: [],
    },
    powered_by_link: '<a target="_blank" rel="nofollow" href="https://www.shopify.com">Powered by Shopify</a>',
    ...Object.fromEntries(Object.entries({ ...objects, order }).filter(([, value]) => value !== undefined)),
  };

  return new PageRenderer(
    theme,
    resources,
    { allowance: store.allowance(route.customer ?? null) },
    {
      money: { moneyFormat: store.shop.money_format, moneyWithCurrencyFormat: store.shop.money_with_currency_format },
      request: { path: route.path, query: new URLSearchParams(queryString) },
      forms: route.forms ?? {},
      globals,
    },
  );
}

/**
 * Renders a piece of Liquid with everything a page on this route would see (shop, settings, cart,
 * customer, the route's product or collection). Used by render tests for snippets.
 */
export async function renderLiquid(
  source: string,
  scope: Record<string, unknown>,
  route: Route,
  fixtures: Fixtures,
  theme: Theme,
): Promise<string> {
  return (await pageRenderer(route, fixtures, theme).engine.liquid.parseAndRender(source, scope)) as string;
}

export interface RenderedPage {
  html: string;
  /** Each section's HTML by section id, as Shopify's Section Rendering API (?section_id=) answers. */
  sections: Map<string, string>;
}

/** Renders a route to a whole page, and keeps each section's HTML for section requests. */
export async function renderRoutePage(route: Route, fixtures: Fixtures, theme: Theme): Promise<RenderedPage> {
  const renderer = pageRenderer(route, fixtures, theme);
  const { html: content, layout } = await renderer.renderTemplate(route.template);
  let html =
    layout === false
      ? content
      : ((await renderer.engine.liquid.renderFile(`layout/${layout}`, { content_for_layout: content })) as string);

  const sections = new Map(renderer.sections);
  for (const embed of APP_EMBEDS) {
    const pill = await renderer.renderStub(embed.stub, {});
    if (!pill) continue;
    html = fillSlot(html, embed.slot, pill);
    for (const [id, section] of sections) sections.set(id, fillSlot(section, embed.slot, pill));
  }
  const { scripts, styles } = renderer.engine.bundles;
  const head = [
    `<link href="${HARNESS_ROUTE}app-stubs.css" rel="stylesheet" type="text/css" media="all">`,
    ...(styles.length ? [`<style data-shopify-bundle>${styles.join('\n')}</style>`] : []),
  ].join('');
  html = injectBeforeClosing(html, 'head', head);
  if (scripts.length) html = injectBeforeClosing(html, 'body', `<script>${scripts.join('\n')}</script>`);
  return { html, sections };
}

export async function renderRoute(route: Route, fixtures: Fixtures, theme: Theme): Promise<string> {
  return (await renderRoutePage(route, fixtures, theme)).html;
}
