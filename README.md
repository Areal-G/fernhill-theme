# Fernhill theme

A Shopify Online Store 2.0 theme for **Fernhill Supply Co.**, a demo shop that sells kitchen workwear and tools.
It works with the Staff Store app: staff sign in, see the staff-only uniforms and pay from an allowance that the
app keeps.

| Desktop                                     | Phone                                     |
| ------------------------------------------- | ----------------------------------------- |
| ![Page not found](docs/img/404-desktop.png) | ![Page not found](docs/img/404-phone.png) |

The pictures in `docs/img` come from `npm run screenshots`, one per preview route and screen size.

## How the theme and the Staff Store app split the work

The app owns everything about allowances. The theme gives it room and reads one customer tag.

- **App blocks.** The product, cart, collection and account sections accept `@app` blocks. In a real shop the app's
  theme app extension renders "Paid from your staff allowance" on the product page, the allowance line in the bag and
  the allowance card on the account page.
- **App embed.** The "$177 to spend" pill in the header is the app's embed. The header only leaves a slot for it
  (`data-app-slot="header"`); the theme draws no pill of its own.
- **Staff-only products.** A product is staff only when it belongs to a collection that uses the `collection.staff`
  template. Customers whose tags include the theme setting **Staff customer tag** (default `staff-store`) see those
  products and their prices; everyone else sees "Staff only", "Staff price" and a sign-in prompt. This hiding is only
  a courtesy: the app's cart validation Function blocks checkout for anyone who is not staff, and that is the
  security boundary.

## Theme settings

| Group      | Settings                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------- |
| Colours    | Ink, muted text, lines, page, cards, forest, forest light, sale                           |
| Typography | Headings (Fraunces, weight 500) and body (Inter, weight 400), both from Shopify's library |
| Staff      | Staff customer tag                                                                        |
| Social     | Instagram, Facebook and TikTok links; the footer shows a link only when it is set         |

## Run it

Node 22.12 or newer.

```sh
npm ci
npx playwright install chromium
npm run preview:build   # renders every route to preview/<name>.html
npm run preview:serve   # http://127.0.0.1:4318 (PREVIEW_PORT to change it)
npm run check           # everything below, in order
```

| Script                | What it does                                                                      |
| --------------------- | --------------------------------------------------------------------------------- |
| `npm run lint`        | Theme Check (zero offenses), ESLint, Stylelint and Prettier, all with no warnings |
| `npm run typecheck`   | `tsc` over the tools and tests, and `checkJs` over `assets/*.js`                  |
| `npm test`            | Vitest: Liquid shims, fixtures, renderer, snippets, sections and theme scripts    |
| `npm run test:e2e`    | Playwright at 1440 and 390 pixels wide, with an axe check on every route          |
| `npm run screenshots` | Full-page pictures of every route into `docs/img`                                 |

CI runs `npm run check` on every push and pull request (`.github/workflows/ci.yml`).

## How the preview works

Shopify renders Liquid on its servers, so the tests render the theme locally instead. `tools/preview` runs the theme
through [liquidjs](https://liquidjs.com) with small, tested stand-ins for Shopify's tags and filters (`section`,
`sections`, `render`, `form`, `paginate`, `t`, `money`, `image_url`, `image_tag`, `font_face` and others). Store data
comes from JSON files in `fixtures/`. App blocks and the app embed are drawn by stubs in `tools/preview/app-stubs`,
which exist only in the preview and never ship with the theme.

The preview does not run Shopify's logic: it shows the state a route describes (a signed-in customer, a cart, a
filtered URL) but does not filter, sort or check out.

## Folders

```text
assets/        base.css, one CSS file per section, and the scripts (custom elements, loaded with defer)
config/        settings_schema.json and settings_data.json
layout/        theme.liquid
locales/       en.default.json (storefront text) and en.default.schema.json (editor labels)
sections/      sections and the header and footer groups
snippets/      icon, image, button, price, product-card and theme-styles
templates/     JSON templates
fixtures/      store data for the preview, one JSON file per product, collection, cart, customer, page and blog
tools/         the preview renderer, its route list and server, and the Theme Check runner
tests/unit/    Vitest tests; tests/unit/assets runs theme scripts in happy-dom
tests/e2e/     Playwright tests and the axe helper
docs/          screenshots and CONTRIBUTING.md
```

## Adding a page

Add one entry to your area's file in `tools/preview/routes/` and any fixtures it needs. The page is then rendered,
served, checked with axe at both sizes and photographed. See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

## Photo credits

The product and lifestyle photos in `fixtures/images` are free Unsplash photos. The photographers are listed in
[`fixtures/images/CREDITS.txt`](fixtures/images/CREDITS.txt). They are preview data only: in a real shop, product
photos come from the store's admin, so none of them are in `assets/`.

## Notes

- Fraunces and Inter are both in Shopify's font library (`fraunces_n5`, `inter_n4`). The preview serves the variable
  versions from `@fontsource-variable`; Shopify serves static weights, so the 650 weight used for small labels shows
  as 700 in a real shop.
- `npm audit` reports a moderate advisory in a dependency of `@shopify/theme-check-node`. No fixed version exists
  yet; it affects only the linter on a developer's machine, never the theme.
