# Site acceptance and field validation

[Sample wardrobe](https://nep-one-change.doubledrum16.chatgpt.site/#wardrobe/t1) · [Studio](https://nep-one-change.doubledrum16.chatgpt.site/#studio) · [Observed provider run](observed-run.txt) · [Same-constraint comparison](greedy-benchmark.json)

## Try it in the first minute

1. Choose **Pair** on the ribbed tank, then **Try a sample wardrobe**. Switch between the jeans and the jeans plus cardigan. The board quotes one purchase and lets you compare both while using zero paid steps. Dates are the shopper's schedule labels. Only the shop SKU has catalogue occasion tags.
2. Choose **Studio** for catalogue planning. In **Stylist**, ask for “Office then dinner, blazer only for dinner”. An explicit negative like “No poplin shirt” excludes that product. The parser supports bounded phrases and product names, with no general language model. Check the resulting pins and filters before applying.
3. Try the price and fit checks. Save chest 86 cm, waist 68 cm and hips 92 cm. Selecting XS for the tank needs explicit confirmation. If an older bag contains XS, the label link requires a renewed review. Only the bag holds quantities. Studio's shopping list counts unique pieces and removes owned items.
4. **Try on** opens the personal preview for one SKU. Check the available count first. For a longer run, Studio offers the affordable first layers or a single preview of the last garment when available. At zero allowance you can still compare for free. The default is one confirmation for all remaining layers. Choose **Review each step before continuing** to require another action between layers. Do not submit someone else's image.

## Technical verification

Use the setup in [QA](QA.md) with Node 24. The browser checks accept a URL and run in Chrome by default or WebKit with WEBKIT=1. They substitute only test fixtures for generation. Never supply personal photos, access secrets or paid credentials as test inputs.

- `npm test` checks a conditional SQL reservation of the remaining run, a collision between two shoppers, cross-session recovery rejection, transient failures, size and spending constraints, stock, billing and analysis. The Worker test uses Miniflare with real D1 emulation and a simulated outbound service.
- `node qa/decisions.mjs` checks direct preview, cart continuity, alternate counts, negation and deletion while offline. `node qa/wardrobe-day.mjs` checks sample and local comparisons.
- `node qa/limits.mjs` tests zero through three available places, jacket-only selection, two separate size exceptions and in-place quantity-preserving replacement.
- `node qa/field.mjs` checks two scripted taps from the grid at public counts of zero, one and two in both languages, sold-out sizes and changed profiles. Scripted time does not measure human comprehension.
- `node qa/safeguards.mjs` runs the size and budget exceptions, variant and quantity transfer, and counts starts on both sides of a manual review checkpoint.
- `node qa/saved-plan.mjs` checks saving a complete comparison without photos or chat, restoring the active occasion, budget and product exclusions after reload, removing the plan and suppressing incomplete label links.
- For shop, mobile, recovery and navigation checks see [browser checks](review/navigation.md). Earlier scores in that document refer only to the prior build.

The public and session ledgers reserve whole runs in one conditional write. Unused places release on interruption and expire after 30 minutes if the tab disappears. Uploads that never reached a create attempt expire after three minutes without activity. Paid starts and uncertain submissions stay counted. A confirmed failed provider job releases capacity under [Clothsy’s refund policy](https://clothsyai.fabricvton.com/docs/api/errors). A provider retry uses the original serialized create request with identical upload IDs and idempotency key. While a create is uncertain, its server-side field holds only this request metadata, with no image bytes, and is replaced by the provider job ID on acknowledgment. Session unlinking removes those references and changes the server-side generation for new consented uploads. A later submission of the same bytes gets a different provider key. The pseudonymous generation marker expires after 48 hours of inactivity on the next start cleanup. This does not reset the spending limits. The next cleanup after 24 hours also clears them. A later rejection cannot reverse an earlier ambiguous start. Such jobs need billing reconciliation. When the start response is lost, polling can recover the matching server record using the in-tab queue position. Deletion unlinks the session across tabs. An unlinking failure gives the user a retry action. The provider's retention terms still apply.

## Evaluation boundary

The [observed run](observed-run.txt) demonstrates receipt of two images following a previous bottom. No independent visual scores, cold latencies or human task times are available. The optional quality review exports whitelisted ratings and timings. Catalogue identifiers remain visible, while private image hashes and photographs are excluded.

For an actual phone trial, obtain informed consent from adult participants. Separately obtain permission for any recording or public disclosure. Count every assigned task, including exits and caps. Use a second evaluator to assess the face, garment outline, color and retention of earlier items. Measure wall time from confirmation through completed download for each run, including recovery. For service latency use automatic mode and analyze reviewed runs separately. Record whether each new participant found a pairing and correctly explained the purchase and credit requirements within 90 seconds.

Analyze de-identified rows with `node scripts/phone-trial.mjs trial.json expectedCount`. Each row has an opaque caseId, true consented, physicalPhone and live flags, a boolean cold flag, language en or vi, discoveryMs, boolean understood, planned layer count and outcome success, failure, capped or abandoned. For a success add elapsedMs, independentReview set to true and scores for identity, color, shape and previous as pass or fail. For a single layer previous must be na. The tool groups by cold status and depth, withholds percentiles below 20 completions per group and omits identifiers. Test fixtures are not eligible field observations.

## Commercial and inventory checks

`node scripts/compare-greedy.mjs` compares a cheapest-first extension with joint planning under the same one-change constraint. The fixed 1,600 scenarios repeat budgets and profiles. They establish a mechanism, with no measured customer uplift. Review the [retailer audit](PILOT-AUDIT.md) and [cost assumptions](BUSINESS.md) for the denominators and bundled-price treatment.

Supplier submissions remain in a manual review queue. They cannot publish themselves. For authorized updates to known SKUs only, `node scripts/stock-review.mjs approved.json` emits a minimal candidate for `lib/stock-snapshot.mjs`. Feed rows must include every known SKU-size combination once, each with sku, size, nonnegative integer units and approval from the upstream reviewer recorded as approved=true. New SKUs require their product details, charts, photos and permissions to be approved and onboarded separately. Review the generated file, run the checks and deploy through the normal release process. The sample uses fictional stock with a per-line ceiling of nine. Real-time stock, reservations, payments and fulfillment require a merchant integration.
