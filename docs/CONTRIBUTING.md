# Contributing

The theme is built in areas that can move in parallel. Each area owns its files; shared files change in small,
separate commits.

## Who owns what

| Area                     | Owns                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Foundation               | `layout/`, `config/`, `assets/base.css`, the header and footer groups, the shared snippets, `templates/404.json`, `templates/page.json`, `tools/`, the test setup and CI |
| Home and journal         | `templates/index.json`, the home sections, blog and article templates                                                                                                    |
| Collections and search   | `templates/collection.json`, `collection.staff.json`, `search.json` and their sections                                                                                   |
| Product, bag and account | `templates/product.json`, `cart.json`, the `customers/*` templates and their sections                                                                                    |

Shared files that every area touches, and how to change them without conflicts:

- **`locales/*.json`**: add keys under your own namespace and keep every level in alphabetical order (a test checks
  it). Storefront text goes in `locales/en.default.json` under `sections.<section_name>.*` (underscores, e.g.
  `sections.main_product.add_to_bag`); editor labels go in `locales/en.default.schema.json` under the same path.
  Snippets use `snippets.<snippet_name>.*`, and text shared by several areas uses `general.*`.
- **`fixtures/`**: one file per resource, so new products or collections never touch someone else's file.
- **`tools/preview/routes/`**: one file per area (`home.ts`, `collections.ts`, `product.ts`, ...). The loader picks up
  every file in the folder.
- **Shared snippets** (`product-card`, `price`, `image`, `button`, `icon`, `breadcrumbs`, `pagination`,
  `staff-customer`): ask the foundation area before changing their output; the snippet tests pin it to boards S1 and
  S2. `staff-customer` is the one place that decides who counts as staff.

## Sections and CSS

- One CSS file per section, named `section-<section-name>.css`, loaded at the top of the section with
  `{{ 'section-<name>.css' | asset_url | stylesheet_tag }}`. Shared components get `component-<name>.css`; the product
  card's is `component-product-card.css`, which any section that renders cards must load.
- Before writing a new rule, check `base.css` for a shared one: `.pill` (its selected look covers `aria-current`,
  `aria-pressed` and `aria-selected`), `.panel` for cream summary cards, `.card-link` for a title link that covers its whole card, `.media` and
  `.heading`.
- Use the tokens in `assets/base.css` (`--color-*`, `--space-*`, `--radius-*`, `--font-size-*`, `--weight-*`). Hex
  colours are only allowed in `base.css`; Stylelint rejects them elsewhere. Class names follow BEM:
  `.block__element--modifier`.
- Scripts are custom elements in `assets/<name>.js`, loaded with `type="module" defer`, typed with JSDoc and checked by
  `tsc --checkJs`. Shared helpers are modules too (`focus-trap.js`, `section-html.js`). The page must work without
  scripts where Shopify allows it. Swap a control for its no-script form with `@media (scripting: none)` or
  `(scripting: enabled)`, never `:defined` or a class the script adds, so nothing moves when the script starts (the
  layout-shift spec checks every route). Unit tests go in `tests/unit/assets` with
  `// @vitest-environment happy-dom`; behaviour across the page goes in Playwright.
- Every visible string goes through `t`. Images use the `image` snippet (or `image_url` and `image_tag` with widths
  and sizes), sit in a fixed-ratio `.media` frame and load lazily below the fold.
- App blocks: sections that accept them list `{ "type": "@app" }` in their blocks and print them with
  `{% render block %}`. In the preview, an app block in a JSON template
  (`shopify://apps/staff-store/blocks/<handle>/<id>`) is drawn by `tools/preview/app-stubs/<handle>.liquid`. The stubs
  that exist are `product-allowance`, `cart-allowance` and `staff-allowance`, plus the header embed `allowance-pill`.

## Adding a route

A route is one page of the preview. Add it to your area's file in `tools/preview/routes/`:

```ts
import { defineRoutes } from './types.ts';

export default defineRoutes([
  { name: 'product', template: 'product', path: '/products/classic-chef-jacket', product: 'classic-chef-jacket' },
  {
    name: 'product-staff',
    template: 'product',
    path: '/products/classic-chef-jacket',
    product: 'classic-chef-jacket',
    customer: 'staff',
    variant: 'White / M',
  },
]);
```

The fields are documented in `tools/preview/routes/types.ts`: `template`, `path` and an optional `query`; the
`customer` (`staff`, `regular`, or none for signed out) and `cart` (`default`, `empty`, `staff-bag`) fixtures; the
template's object (`product` with an optional `variant`, `collection`, `page`, `blog`, `article` as
`"blog/handle"`, `search`, or `order` as one of the customer's order names such as `"#1042"`); and preset `forms` states such as `{ customer: { postedSuccessfully: true } }`.

Each route is written to `preview/<name>.html`, served at its `path` and at `/_/<name>`, checked with axe at both
sizes by `tests/e2e/a11y.spec.ts`, and photographed by `npm run screenshots`. When two routes share a path, the
first one listed answers it; use `/_/<name>` for the others.

## Adding a fixture

Fixtures are JSON files validated by the schemas in `tools/preview/fixtures/schema.ts`. The file name must match the
handle, and every reference (a product in a collection or cart, an image file) must exist, or loading fails with the
file and the field.

```json
{
  "id": 112,
  "handle": "linen-tea-towel",
  "title": "Linen tea towel",
  "vendor": "Fernhill",
  "type": "Kitchen",
  "tags": ["kitchen", "new"],
  "description": "<p>Washed linen that dries fast.</p>",
  "created_at": "2026-11-20T09:00:00Z",
  "price": 1400,
  "images": [{ "file": "towel.jpg", "alt": "Striped linen towel on a rail", "focal_point": "50% 50%" }],
  "metafields": { "custom": { "subtitle": "Washed linen" } }
}
```

Save that as `fixtures/products/linen-tea-towel.json`. Prices are in cents. Products with options list
`options` (`[{ "name": "Size", "values": [{ "name": "S" }, { "name": "M" }] }]`) and can mark combinations sold out with
`"sold_out": [{ "Size": "M" }]`. Colour values with a swatch use `{ "name": "Sage", "swatch": "#9fb39c" }`. Card
subtitles live in `metafields.custom.subtitle` and plain badges in `metafields.custom.badge`. New photos go in
`fixtures/images/` with their photographer added to `CREDITS.txt`.

Collections list their products by handle; `fill_to` sets the product count Shopify would report for a bigger
collection. A collection with `"template_suffix": "staff"` makes its products staff only.

## Commits

Small commits, each passing `npm run check`. The subject is imperative and under 72 characters; the body says why
when it is not obvious.
