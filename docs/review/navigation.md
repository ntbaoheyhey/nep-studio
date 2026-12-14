# Nếp release review, 14 December 2026

The earlier [independent product review](shop-result.md) and the navigation design review preceded this implementation. The navigation plan scored 8.50 on its first pass. It passed at 9.25 after adding explicit geometry, scroll restoration and focus checks. Those scores describe the design proposal.

The table below is the implementing assistant's self-assessment after browser checks. The first four dimensions carry equal weight. The minimum is 9.0 overall and 8.5 in every row, including the separate commercial check. An unbounded spend path, missing consent or broken required flow is a veto.

| Criterion | Score | Evidence and remaining risk |
| --- | ---: | --- |
| Technical depth | 9.4 | The solver has independent exhaustive checks. A five-piece simulated run reused the previous outputs in order. An interrupted second result could be retrieved with zero starts left. Real network failures before the job handle arrives still depend on server idempotency. |
| Coherent interaction | 9.2 | Stable controls on two engines, in two languages, and at 12 viewport sizes. Focus and scroll checks include the short landscape layout. Real phone keyboards and assistive technology remain untested. |
| Credible shopper impact | 8.9 | A shopper can compare two owned pieces, one store item and the incremental cost of another occasion. Size, quantity, ownership, price and the handoff destination are checkable. No measured conversion or returns evidence. |
| Creative idea | 8.9 | The same wardrobe can support a new purchase, a different occasion or a cheaper substitute. The daily plan makes one change explicit and reuses matching image steps. Color advice is a heuristic. |
| Commercial testability | 9.0 | The [pilot design](../BUSINESS.md) and [offline audit](../PILOT-AUDIT.md) account for non-buyers and returns. A retailer with actual checkout, cost data and an agreed observation window is still required. |

**Software self-assessment 9.10/10.** The live image-quality and retailer pilot decisions remain open. No award, accuracy rate or profit is implied.

## Repeatable checks

Use the local setup in [QA](../QA.md). Each command accepts the site origin as its optional first argument. Repeat with WEBKIT=1. Browser automation runs in isolated contexts with catalogue fixtures. All generation requests are intercepted.

| Command | What it checks |
| --- | --- |
| `node qa/navigation.mjs` | A tolerance of one CSS pixel on header and control geometry, background restoration, direct panel switches, Escape, backdrop, mobile menu, sticky tools, language, search, sort, filters and rotation. |
| `node qa/keyboard.mjs` | External behavior via accessible names, focus placement, hit tests and browser Back. Checks the centers of sampled controls and both vertical edges on controls up to 100 px high. |
| `node qa/shop.mjs` | All 18 products in English and Vietnamese, size charts, bag lines, label pages and Studio pins. Includes a stale browser storage fixture. |
| `node qa/retrieval.mjs` | Session limit, new consent, simulated failed top-result retrieval, reopening and polling the existing job at zero capacity, download control and deletion. |
| `node qa/wardrobe.mjs` | Denied camera permission, one and two clothing cards, incompatible choices, three-step preview, sizing and bag persistence. A Chromium canvas simulates the shutter in portrait and landscape and verifies stream closure on panel changes. |
| `node qa/mobile.mjs`, `node qa/choice.mjs`, `node qa/rescue.mjs` | Studio interactions, labels, shopping list, forms, repeated outfits, substitutions, budget and measurement recovery, and selected axe checks. |

Run `node qa/simulated.mjs` **locally only**. It writes a test supplier submission to local D1. It covers validation, a shared prefix, two accessories and a cold five-step queue.

The short [Vietnamese walkthrough](../wardrobe-navigation.mp4) uses catalogue garments and a simulated camera. It ends before a personal photo or paid request. The older long walkthrough shows the prior interface.
