# English-first storefront · 14 December 2026

The shop, Studio, Collection, Stylist, wardrobe, fitting flow, bag and label pages now use a shared palette. The fixed header uses cobalt and a yellow active tab. Pink distinguishes Stylist and saved pieces, blue identifies wardrobe controls, and mint highlights the bag total. Color always appears alongside a label or selected state. The campaign features a fictitious adult and the original flower mark. See the [asset ledger](ASSETS.md).

![Shop, filter panel, personal wardrobe and Studio](screenshots/shop/navigation.jpg)

## Choosing a piece

**Try sample looks** opens the free sample wardrobe. Optional AI credits are quoted separately. Pick several colors and one available size under **Filter & sort**. The live result count reflects the intersection with occasion, brand, category, favorites and search. A size filter does not preselect a size for checkout. The demo uses a fixed stock snapshot.

## Typography and interaction

Chrome reported DM Sans and Arial in all five Vietnamese navigation labels on the previous release. Three glyphs in “Bộ sưu tập” fell back to Arial. The new build serves local Latin and Vietnamese subsets of Plus Jakarta Sans for controls and Nunito for display. All five labels rendered in Plus Jakarta Sans alone. Chrome inspects actual platform fonts. WebKit checks layout and interaction separately.

A fresh browser starts in English regardless of its locale. **VI** selects Vietnamese, **EN** returns to English, and the setting persists on this device. Search hides the campaign while open. Product cards reserve space for both actions. The wardrobe and try-on forms load on demand. Sample photos, personal uploads and try-on results are separate paths.

## Release checks

- 112 automated Node tests and 18 primary garment image checks passed. The production build and TypeScript checks passed.
- All 19 browser suites passed on Chrome and WebKit locally. Navigation covered two languages and 12 viewports per engine. Header movement and return-position error were 0 px. Keyboard checks covered 1,086 focus stops. Style, keyboard and navigation tests passed again after a final filter spacing adjustment.
- The new [style regression test](../qa/style.mjs) checks the fresh language, saved preference, rendered fonts, control bounds and multi-color stock filters. The test narrows four red or green items to three in XS and restores the grid after a product visit. It also runs automated accessibility checks at 390 px.
- The local fixture completed a five-item chain with two accessories. No billable render, private portrait or real camera was used in this review. Live image fidelity and physical-device usability still require separate checks.

## Local performance comparison

Each cell is the median of seven cold Chrome contexts per production build. The comparison alternated the old and new versions in English. Chrome requested a 3× CPU slowdown, 60 ms network latency and 10 Mbit/s downstream. The allowance endpoint always returned two simulated credits. These lab observations cannot establish real network or customer performance.

| Measure | Previous mobile | New mobile | Previous desktop | New desktop |
|---|---:|---:|---:|---:|
| Encoded page and asset bodies, bytes | 490,634 | 403,714 | 538,688 | 431,928 |
| Font bodies, bytes | 189,696 | 87,924 | 189,696 | 87,924 |
| Script bodies, bytes | 181,996 | 169,698 | 181,996 | 169,698 |
| Largest contentful paint, ms | 268 | 300 | 256 | 300 |
| Fonts ready and credit count displayed, ms | 668 | 566 | 668 | 553 |
| Sum of unexpected layout shifts | 0 | 0 | 0.0182 | 0.0010 |

Mobile used 17.7% fewer bytes and desktop used 19.8% fewer. The new campaign image became the largest visible element. Its median paint came 32 ms later on mobile and 44 ms later on desktop. The credit count and fonts were ready 102 ms earlier on mobile and 115 ms earlier on desktop. That last measure tracks a custom milestone. Measuring interaction latency requires a separate test.

To repeat the comparison, serve the archived 6ed2cb8 build and the current production build on separate local ports and run `node qa/paint.mjs http://127.0.0.1:4319/ http://127.0.0.1:4318/`. The script excludes the simulated API response and response headers from the byte count. See the [browser setup](QA.md).
