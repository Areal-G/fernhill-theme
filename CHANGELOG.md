# Changelog

## 0.1.0 (2026-12-14)

The first complete version of the theme: every page on the boards, at desktop, tablet and phone widths.

### Pages

- Home: hero with the team-store card, shop by category, best sellers with topic pills, the team band, "Tested on the
  line" with figures, journal stories and the perks row.
- Journal: blog with topic pills and pages, and the article page.
- Collections: filters (a drawer on phones), sort, type pills, pagination, search with its empty state, the list of
  collections and the staff-only collection with its sign-in card.
- Product: gallery with thumbnails, colour swatches and size buttons, quantity, perks, details tabs, "Wear it with"
  recommendations and the phone's sticky Add to bag bar. Staff-only products show "Staff price" to everyone else.
- Bag: quantity changes saved as they happen, per-line errors from the Ajax Cart API (422) with checkout held until
  they are fixed, and the empty bag.
- Account: sign in, register, account overview, order and addresses.
- Header and footer groups, the announcement bar and the 404 and plain page templates.

### For apps and developers

- `@app` block slots on the home hero and team band, product, bag, collection, staff collection and account pages,
  and an app embed slot in the header.
- The **Staff customer tag** theme setting, read in one place (`snippets/staff-customer.liquid`).
- A `data-cart-bag` / `data-cart-count` hook on the header bag link, kept up to date by the cart scripts.
- Every form works without JavaScript, and controls swap with the `scripting` media feature so pages do not move
  while scripts start.

### Tooling

- A preview that renders the theme with sample shop data, answers `?section_id=` like Shopify's Section Rendering
  API, and serves every route.
- Theme Check with no offenses, ESLint, Stylelint, Prettier, `tsc --checkJs` over the scripts, Vitest unit tests,
  Playwright tests with axe at both sizes, layout-shift and tablet checks, and screenshots of every route.
