# Verification record • 15 December 2026

The [site acceptance guide](FIELD.md) includes the new navigation, interrupted retrieval, shopping and focus checks. The earlier [camera and navigation walkthrough](wardrobe-navigation.mp4) uses a simulated camera.

The [design review](review/result2.md) evaluated an early concept. It does not score the current release. User comprehension, commerce and photo quality remain open.

| Check | Evidence | Status |
|---|---|---|
| Catalogue and sizing | All 18 primary files passed the shared checks. Range gaps, edge cases and preference ties tested. Three fictional labels. | Passed |
| Search | All twenty ordered pairs compared with an independently implemented brute-force oracle, including a greedy failure. Each occasion has at least two labels per category. | Passed |
| Local tests | 112 Node test groups, including two language patterns, mock layers, backoff, caps and reservations. | Passed |
| Mobile web | Public Chrome 390 × 844 and WebKit 375 × 844 and 390 × 844. Picked items, owned toggles, swap, size, shopping link, consent screen, chat with follow-up, budget gap, localization, favorites and intake form opened. Checked 360 × 800 with local mock and 1430 × 982 visually. Emulated viewport only. | Passed in tested browsers |
| Accessibility | axe on main screen, comparison, profile, upload and intake. Missing intake label fixed and retested. No flagged WCAG 2 A/AA or 2.1 AA rules on these screens. Manual assistive technology testing pending. | Automated checks passed |
| Performance | One hosted run reported 484,354 bytes in Chrome resource timing and 429,623 bytes in WebKit. These are transfer sums for listed resources, not full document totals or a latency benchmark. | Observation |
| Merchant review | A single waist value was rejected and a complete local submission persisted with HTTP 200. Semantic image compliance requires human review. | Passed locally |
| Provider flow | A non-person fixture stayed local. Two simulated calls for the base, one more for the jacket. Deletion removed the preview. | Mock passed |
| Real API | Reused the finished trousers step and called the deployed start and poll endpoints for both following pieces. Top 24.078 seconds, jacket 23.116 seconds, both HTTP 200 JPEG. No participant images included. | Warm chain passed |
| Live deployment | Public anonymous GETs to the page, primary JPEG, mode and a storefront returned HTTP 200. Live mode was enabled at verification. A public allowance and a separate judging allowance are set. | Deployed |
| Physical phone and population quality | One observed chain demonstrates delivery. Cold-start timing, independent garment fidelity and representative device checks still need a trial. | Open |
| Business | No brand price quote, paying merchant, experimental orders or net profits. | Open |

## Mix & match

The [current wardrobe flow](SHOP.md) separates garment photos from the optional portrait. Use `node qa/mix.mjs` and `WEBKIT=1 node qa/mix.mjs` to check the names and behavior of the two shop actions, sample comparison, clothes editing and the one-item and outfit previews. The camera is stubbed and all billable requests are blocked.

## English-first interface

[Initial palette and typography verification](REFRESH.md) covers the typography regression, English and Vietnamese navigation, stock filters and the local comparison with the previous build. The screenshots of Shop and the primary flows reflect this update. Earlier videos and the initial design review predate the new colors.

## Reproduce

Use README setup. Run npm test and npm run images. For browser QA install Playwright and axe locally under qa with npm install --prefix qa --no-save playwright@1.66.0 @axe-core/playwright@4.14.1. Install Chrome or use Playwright WebKit. Start the local app with npm run dev -- --port 4317. Run node qa/mobile.mjs or set WEBKIT=1 for WebKit. This test blocks generation and accepts a public demo URL as its optional first argument. Run node qa/simulated.mjs on a fresh local test database, with dev server port 4317. It intercepts all generated image requests and creates a local review entry. It never posts a brand to production.

## Acceptance protocol for remaining live tests

Use a consenting adult testing their own photograph. Separate private processing permission from permission to record, publish and grant promotional rights. Do not save, publish or commit a customer photo without that permission.

1. On a physical phone, record browser, network, aspect and compressed byte count. Enter the code privately if needed. Select t1 and b1 in the first look. Start from a new photo. Record queue time, individual layer time, combined elapsed time, errors and balance change.
2. Inspect face continuity, bottom retention, top neckline and shape, color family and structural artifacts. Reject identity or garment failures. Repeat from an empty selection via chat. For the same prior layers test the added o1 jacket and confirm only one new stage. Compare identical repeats, which should use cached blobs.
3. Check both flows can still choose sizes and open the store. Delete local results. Record observations without the person's photo. If publication consent is available, insert the actual phone footage with visible AI labels and the measured timing into the script. Preserve the original generated bytes. If the model fails, report it and fix the input or title before another charge.
4. Require the pre-set limits in [plan](PLAN.md). Test unrelated shoppers only after rights, retention, capital and capacity are confirmed. Do not use a few cases to claim an accuracy rate.



## Final revision

Both engines also passed the public 360, 390, 768 and 1440 pixel checks for an actionable repair, no-solution, first-screen price visibility and restored sizing. Test the feature additions via **node qa/rescue.mjs** and **node qa/choice.mjs** with the same optional site URL. The additional suite checks repeated garments, voluntary undo, SKU exclusion, backup accounting and constraint trade-offs. Three screens run axe checks. Automated tests cover sequential execution, pause after a completed layer, reuse on resume, multipart accessories, image integrity and HTTP 503 retries. [Decision record and stress data](EVALUATION.md).


## Result retrieval regression

The Workers runtime rejects the fetch redirect mode named error. A successful generation previously ended in a 503 at the result proxy. A workerd regression test now exercises the production poll handler with a mocked provider. The deployed queue returned two subsequent original JPEGs at 1000 × 1500 with the AI label intact. The input was a previously completed first stage. There were two new completed requests and six polls in that run. This is one integration observation. No physical phone or real accessory claim follows from it. A simulated cold five-piece browser run verified one confirmation, ordered b1, t1, o1 and two accessory submissions followed by a final download link. Accessory fidelity is unverified.


## Product and wardrobe layout

The shop is the entry page. The previous Studio and its automated checks start at #studio. Six additional test groups cover all product and wardrobe category combinations, matching prefixes, bag lines, local color extraction, ordered server approval slots and retry safety. See [wardrobe QA](SHOP.md) for the camera and upload scope.
