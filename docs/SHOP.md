# Shop and wardrobe • 15 December 2026

[Shop](https://nep-one-change.doubledrum16.chatgpt.site/) · [Example product](https://nep-one-change.doubledrum16.chatgpt.site/#product/t1) · [Mix & match](https://nep-one-change.doubledrum16.chatgpt.site/#wardrobe/t1) · [Two-occasion Studio](https://nep-one-change.doubledrum16.chatgpt.site/#studio)

The store starts with products. The phone grid has two columns and a wide screen has four. A shopper can go straight from a product to a sized bag line. Using the camera is optional. The header keeps the same bag and saved products across Shop and Studio. Studio has separate named actions for saved looks and its shopping list. Confirm sizes before transferring a plan to the bag. All labels are fictional and checkout handoffs remain simulations.

## Try a sample outfit

**One top, two looks** is a guided demo. Choose **Try sample looks** to start with the same red tank, jeans and cardigan every time. To start from a different product, use the yellow **Mix & match** button on its card. The styling demo works without a portrait or AI credits.

## Search by color and size

**Filter & sort** accepts multiple color families and one in-stock size. The swatches come from the catalogue. Selecting Red and Green shows both families. Selecting XS narrows them to three pieces because the green sweater is sold out in that size. Clear a single filter above the grid, or clear the full selection. The size filter does not choose a purchase size or override measurement guidance.

## See a piece with your own clothes

**Mix & match** compares garment photos for free. **Try on me** opens an optional AI preview of one store item using a separate full-body photo. Neither shortcut starts a paid request or turns on the camera.

![Shop actions, Mix & match, choosing a garment and the resulting outfit](screenshots/shop/navigation.jpg)

1. Open the ribbed knit tank. Inspect the chart and choose M. Tap **Mix & match** here or on the product card. The example shows your chosen item with two complementary sample garments.
2. Select **Try with sample clothes**, **Take a photo**, or **Upload photos**. Shoot one whole garment per image. No person in the garment shots. JPEG, PNG or WebP up to 20 MB before local normalization. The shutter creates a still and closes the stream. If camera access is denied, the native capture input or library works independently. The browser requests no microphone.
3. Pick the type of each item. Tap **See outfit** for a single garment. For two items, choose one or tap **Use both pieces** when the types are compatible. Use jeans and a cardigan to see both individual pairings and the combined look. Use jeans and a skirt to compare two alternatives. A top cannot occupy the same slot as another top. The original store item remains in each combination. Color feedback uses a central color sample and corner-background heuristic. Patterned garments or busy backdrops can mislead it.
4. The free local board distinguishes owned garments and one new purchase. Only the store item can enter the bag. Tap **How AI credits work** to compare costs. Choose **Try this outfit on me** for an optional personal preview. Inspect the quoted count, supply a separate full-length adult portrait with rights, then opt in. Items already rendered in a matching prefix can be reused. If public capacity is insufficient, select a less expensive pairing or keep comparing locally.
5. A completed run can be downloaded. Select a size on the product page or add the store piece directly from a finished preview with a size chosen. The demo accepts no payments.

The two sample entry points open a two-piece outfit when only two public or session credits are available and a fresh three-item preview would exceed that amount. Switch to **Both** to see the full outfit for free. If a limit arrives late, the app respects manual selections. **Use my own clothes** clears an unrendered sample and returns to the photo options. **Edit my clothes** retains personal items and avoids silently removing saved or pending image results.

## Data handling

Raw clothing images, normalized JPEGs and the portrait live in browser memory until cleared or the tab is closed. No remote classification is used. The user's own pieces enter the existing server flow only on confirmation. Typed garment titles come from a fixed list. On a personal run only one catalogue SKU and one or two distinct eligible wardrobe categories are valid, ordered bottom, top, outer. Every paid stage is checked against its declared run, ordered position, remaining credit limit and prior request hash. D1 limits duplicate launches. The batch ledger contains hashes, step positions and time. It is pruned after 24 hours on subsequent declarations. No personal images go into the catalogue or bag. The provider's [review terms](https://clothsyai.fabricvton.com/tos) still apply to uploaded assets.

## Checks and limitations

Use **node qa/wardrobe.mjs** with the optional base URL and the same test setup as [QA](QA.md). Set WEBKIT=1 for WebKit. The QA intercepts billable calls and never submits a real person. It uses sample clothing photos as test fixtures. Both Chrome and WebKit passed 320, 360, 390, 820 and 1440 px widths. The shutter test uses a simulated video track on Chrome, denied access is tested in both engines. These checks cannot establish results on physical cameras, real-person output or any commercial uplift.

The scores in this paragraph refer to historical prototypes. The earlier software review scored 8.80, identified unlabeled mobile shortcuts and a confusing three-way comparison, and prompted a second interface pass. The [revised review](review/shop-result.md) scored technical depth 9.4, interaction 8.9, shopper impact mechanism 9.1 and originality 8.8. The mean 9.05 met the existing 9.0 bar. Commercial testability 9.0 met the separate 8.5 floor. This is a separate AI evaluation using screens and verification notes, not contest judging. The most recent pass added context-specific labels and per-variant credit information.

For a retailer pilot enroll all eligible item-page visitors before showing the feature. Measure retained contribution per assigned shopper after returns, fulfillment and rendering costs, including non-buyers, capped sessions and people who decline camera permission. Keep the same checkout in both arms. Pre-register the window, abandonment limits, sample size and minimum meaningful lift using the retailer's data. Compare avoidable purchases via the same return-reason fields in both arms. Time to a pairing is a diagnostic in the treatment arm only. No tracking is active in the prototype.

## Return to a decision

In Studio open **Saved looks** and choose **Save both occasions**. Opening a saved plan restores both sets of catalogue pieces, active occasion, budget and applied constraints. Prices and fit use the current profile and owned list. Saved plans exclude uploaded garments, photos, chat messages and credentials. In the bag use the size selector on an existing line to preserve quantity. A stale size needs a separate review for each affected item.
