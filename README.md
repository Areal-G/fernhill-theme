# Fernhill theme

A Shopify Online Store 2.0 theme for **Fernhill Supply Co.**, a demo shop that sells kitchen workwear and tools.
It works with the Staff Store app: staff sign in, see the staff-only uniforms and pay from an allowance that the
app keeps. Version 0.1.0; see [CHANGELOG.md](CHANGELOG.md).

| Page                         | Desktop                                                    | Phone                                                    |
| ---------------------------- | ---------------------------------------------------------- | -------------------------------------------------------- |
| Home, signed in as staff     | ![Home](docs/img/home-staff-desktop.png)                   | ![Home](docs/img/home-staff-phone.png)                   |
| Collection                   | ![Collection](docs/img/collection-desktop.png)             | ![Collection](docs/img/collection-phone.png)             |
| Staff collection, signed out | ![Staff collection](docs/img/collection-staff-desktop.png) | ![Staff collection](docs/img/collection-staff-phone.png) |
| Product, signed in as staff  | ![Product](docs/img/product-staff-desktop.png)             | ![Product](docs/img/product-staff-phone.png)             |
| Bag with a staff limit error | ![Bag with an error](docs/img/cart-cap-error-desktop.png)  | ![Bag with an error](docs/img/cart-cap-error-phone.png)  |
| Account                      | ![Account](docs/img/account-desktop.png)                   | ![Account](docs/img/account-phone.png)                   |
| Journal                      | ![Journal](docs/img/blog-desktop.png)                      | ![Journal](docs/img/blog-phone.png)                      |

`npm run screenshots` takes these pictures, one per preview route and screen size, into `docs/img`.

## Live demo

**https://fernhill.arealjagema.com**

The demo is the preview below, built as plain files and hosted on Netlify from the `demo` branch. Every visitor sees
the shop as a signed-in staff member, with the staff uniforms, prices and allowance; a bar at the top says so and
links to the Staff Store app's admin. The bag works and stays in your browser after a reload; checkout, Sign out and
the other forms show a short note instead.

`npm run demo:build` writes the site to `dist/`, with a `_redirects` file that gives every page its shop address
(`/products/...`, `/cart`), serving the staff page wherever there is one; every page also opens at `/_/<route>`. `npm run demo:serve` serves it
the same way at http://127.0.0.1:4320. The demo's scripts in `tools/demo/browser` are added to the built pages only,
never to the theme.

## How the theme and the Staff Store app split the work

The app owns everything about allowances. The theme gives it room, reads one customer tag and shows the errors the
cart returns.

- **App blocks.** These sections accept `@app` blocks and print them where the app expects them:

  | Page       | Section                                    | What the Staff Store app puts there                                   |
  | ---------- | ------------------------------------------ | --------------------------------------------------------------------- |
  | Home       | `hero`, `team-band`                        | The "Team store" card on the photos and the "My staff allowance" card |
  | Product    | `main-product`                             | "Paid from your staff allowance" under the size buttons               |
  | Bag        | `main-cart`                                | The allowance line in the order summary                               |
  | Collection | `main-collection-staff`, `main-collection` | The allowance card on the staff collection; a free slot on others     |
  | Account    | `main-account`                             | The allowance card above the orders                                   |

- **App embed.** The "$177 to spend" pill in the header is the app's embed. The header only leaves a slot for it
  (`data-app-slot="header"`); the theme draws no pill of its own.
- **Staff-only products.** A product is staff only when it belongs to a collection that uses the `collection.staff`
  template. Customers whose tags include the theme setting **Staff customer tag** (`staff_tag`, default
  `staff-store`) see those products and their prices; everyone else sees "Staff only", "Staff price" and a sign-in
  prompt. `snippets/staff-customer.liquid` is the one place that reads the setting.
- **Cart errors.** The app's limits reach the theme as Ajax Cart API errors: a `422` from `/cart/change.js` or
  `/cart/add.js` with a `description` such as "You can buy up to 3 with your staff account." The bag shows it under
  that line, keeps the quantity the shopper asked for and holds the Check out button until the line is fixed. The
  product page shows add-to-bag errors next to its button.
- **Checkout is the real boundary.** Hiding staff products and prices in the theme is a courtesy. The app's cart
  validation Function blocks checkout for anyone who is not staff or who is over a limit, whatever the theme shows.
- **Header bag count.** The header's bag link carries `data-cart-bag` and its count `data-cart-count`. Cart scripts
  (the theme's, or an app's) find the link by `[data-cart-bag]` and replace it with the header section's fresh HTML;
  a unit test fails if the header loses either hook.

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
| `npm run test:e2e`    | Playwright at 1440 and 390 pixels wide (and 768 for the tablet check), with axe   |
| `npm run test:demo`   | Playwright against the built demo in `dist/`, served with its `_redirects`        |
| `npm run screenshots` | Full-page pictures of every route into `docs/img`                                 |

At 0.1.0, `npm run check` runs Theme Check with no offenses, 611 Vitest tests in 50 files, 226 Playwright tests
(desktop and phone, including 28 tablet-width checks; 50 more are skipped where a test belongs to one size only) and 58
screenshots.

CI runs `npm run check` on every push and pull request (`.github/workflows/ci.yml`).

## How the preview works

Shopify renders Liquid on its servers, so the preview renders the theme with sample shop data instead. `tools/preview` runs the theme
through [liquidjs](https://liquidjs.com) with small, tested stand-ins for Shopify's tags and filters (`section`,
`sections`, `render`, `form`, `paginate`, `t`, `money`, `image_url`, `image_tag`, `font_face` and others). The sample
shop data comes from JSON files in `fixtures/`. App blocks and the app embed are drawn by stubs in `tools/preview/app-stubs`,
which exist only in the preview and never ship with the theme.

Like Shopify, the preview server answers `?section_id=<id>` on any route with only that section's HTML (the Section
Rendering API), so the theme's scripts and the end-to-end tests fetch real section markup. Only the Ajax Cart API
(`/cart/*.js`) is answered inside the tests.

The preview does not run Shopify's logic: it shows the state a route describes (a signed-in customer, a cart, a
filtered URL) but does not filter, sort or check out.

## Folders

```text
assets/            base.css (tokens and shared rules such as .pill, .panel, .card-link), one CSS file per section
                   or component, and 13 scripts: custom elements and helpers, loaded as modules with defer
config/            settings_schema.json and settings_data.json
layout/            theme.liquid
locales/           en.default.json (storefront text) and en.default.schema.json (editor labels)
sections/          28 sections, including the header and footer groups
snippets/          shared pieces: product-card, article-card, price, image, icon, button, breadcrumbs, pagination,
                   facets, variant-picker, quantity-input, form-errors, staff-customer and theme-styles
templates/         JSON templates, including collection.staff and customers/*
fixtures/          sample shop data for the preview: products, collections, carts, customers, pages and blogs
tools/preview/     the renderer, Shopify tag and filter stand-ins, routes, app stubs and the preview server
tools/demo/        the static demo build, its _redirects, the demo server and the bag scripts for the browser
tools/             also the Theme Check runner
tests/unit/        Vitest: preview, fixtures, Liquid tags, every section and snippet, and the scripts in happy-dom
tests/e2e/         Playwright: behaviour, axe, layout shift and the tablet width
tests/demo/        Playwright against the built demo: bag, staff view, account and every link
tests/screenshots/ the specs that take docs/img
docs/              screenshots and CONTRIBUTING.md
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
