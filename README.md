# Nếp · Shop and style

Nếp helps a shopper plan an outfit around something they already own. Start with a piece or describe two occasions in English or Vietnamese. Keep the same bottom and change one top or add or remove a jacket. See what to pack and what the union of unowned pieces costs.

[Shop](https://nep-one-change.doubledrum16.chatgpt.site/) · [Mix & match](docs/SHOP.md) · [Open Studio](https://nep-one-change.doubledrum16.chatgpt.site/#studio) · [Research](docs/RESEARCH.md) · [Decisions](docs/DECISIONS.md) · [Assets](docs/ASSETS.md)

[Previous 28s walkthrough · Vietnamese, simulated camera](docs/wardrobe-navigation.mp4) · [Previous English walkthrough · 2m 09s](docs/walkthrough.mp4) · [Verification](docs/QA.md) · [Pilot economics](docs/BUSINESS.md) · [Submission](docs/SUBMISSION.md)

![Nếp on mobile showing the shop, wardrobe example, garment selection and outfit board](docs/screenshots/shop/navigation.jpg)

[Current release checks](docs/FIELD.md) · [Earlier prototype evaluation](docs/EVALUATION.md) · [Offline pilot audit](docs/PILOT-AUDIT.md)

## Find something to wear

The shop opens in English. Choose **VI** for Vietnamese. Nếp remembers an explicit language choice on this device. In **Filter & sort**, select any number of color families and one in-stock size. The count updates before you leave the panel. Return from a product to keep your filters and scroll position.

[Shop on desktop](docs/screenshots/shop/grid1440.jpg) · [Filter on mobile](docs/screenshots/shop/filters.png) · [Interface and performance checks](docs/REFRESH.md)

## Mix & match or try on me?

Choose **Mix & match** on any piece to see it with clothes you own. Take or upload one photo per garment, up to two. Pick the garment type, then select **See outfit** for one garment, or choose a combination for two. **Try with sample clothes** opens a free example without asking for a camera or portrait.

Use **Try on me** for one shop item or **Try this outfit on me** for a selected combination. These actions open the separate full-body photo and review step. The app quotes the AI cost before asking for consent.

## Try without credits

Tap **Try sample looks** on the product grid for two outfits built around one 390,000 ₫ top. Viewing the combinations costs no credits. A new three-layer AI preview needs three. At two available places, the sample starts with the affordable pair. Move the coat between appointments without swapping the dates. To use your own clothes, choose the ribbed knit tank and **Pair with my clothes**. Add one or two garment photos and choose each type to compare the local combinations. The bag counts only new products. All stores are illustrative. See the [shopping walkthrough](docs/SHOP.md).

In Studio, switch Office to Dinner to see two labeled editorial images. Compare both looks. Open an item to mark it owned. Use My fit to enter body measurements in cm. Try 86 chest, 68 waist, 92 hips and a relaxed preference. Open the shopping list to follow each fictional label’s simulated handoff. Switch to VI and try “Đi làm rồi ăn tối dưới 1,5 triệu, không váy”. Catalogue boards are compositions. Live personal renders are marked Clothsy.

Set a budget of 1,700,000 ₫ to see a single-swap fix. At 900,000 ₫ try **Wear it twice**. In the list tap **What if I skip this?** to remove the item from both looks. A backup can be undone. Compare shows the cost of different change rules. Confirm the listed queue once. Keep the tab open. The studio applies each piece to the last finished image, then shows the final outfit. You can stop after the current piece, resume from a completed prefix and download each stage.

## Run with Node 24

Use a recent Node 24 and npm 10. No external account is required for the local studio.

~~~sh
npx -y -p npm@10.9.4 -c 'npm run install:ci'
npm test
npm run images
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_jobs.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_counters.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_outfit_limits.sql
npm run dev
~~~

Run each migration once on a fresh checkout. Use npm start after building to use the migrated production preview. Hosted deployment applies the same SQL via Sites. The native project id is specific to this deployment. To fork onto Sites use your own project id. For a new production host set CATALOG_ORIGIN to its HTTPS origin, serving /img/*.jpg directly with no redirect.

## API and data flow

The Vinext Worker exposes /api/mode, /api/start, /api/poll, /api/erase and /api/brand. Set CLOTHSY_API_KEY only in server secrets, PUBLIC_LAYERS to your total public start allowance, JUDGE_CODE and RESERVED_LAYERS separately. Leave undefined to disable live calls. Tests use mock providers. The additional /api/release action frees unused holds on interrupted runs. The browser normalizes a consenting adult’s portrait to JPEG, drops camera metadata and requests one layer at a time. A server-validated catalogue id supplies the primary garment URL and English title. A finished image becomes the next person input, starting with bottoms. Try-on results illustrate appearance. The chart matcher handles size independently.

D1 caps starts globally, per session and by pool. A stable digest of session, input bytes and SKU/title prevents duplicate starts. Retrying an uncertain call keeps the same idempotency key. The tab holds original result blobs and shares matching prefixes across changes. Before confirming a run you can opt in to 30-minute receipt recovery. Refresh that tab and select a step to retrieve the image without re-uploading. Session storage contains a random run ID, queue position, expiry and any remaining public catalogue IDs. An unfinished catalogue sequence can continue from the verified result. Release unused holds, select the remaining items and confirm again. A matching server digest is required and later dispatched steps cannot be replayed from an earlier receipt. Personal photographs and accessories must be reselected after refresh. Download outfit saves the unmodified result with its AI label. No photo storage in the app database. Local deletion drops the tab’s copies and invalidates upstream job references. The browser binds consent to the current session generation to reject stale uploads across tabs. Uploaded files may remain at Clothsy for 35 days, with separate review copies for up to 90 days under [its API terms](https://clothsyai.fabricvton.com/tos). Use only your own adult photo with consent.

The supplier form stores submissions for manual review in a separate D1 table. It does not publish to the live inventory automatically. Generated campaign images are clearly distinct from paid renders. The three labels, pricing, charts and shopping pages are demonstration data.

Software under [MIT](LICENSE). See [asset terms](docs/ASSETS.md).



## Limits and reproducibility

The live API returned both the top and the jacket from a recovered trousers result. The browser queue is also covered by simulated tests. A full cold start on a physical phone remains outstanding. [Verification and browser QA](docs/QA.md) lists exact limitations. Merchant URLs, inventory and charts are synthetic. No orders are accepted.

Run node scripts/images.mjs with no argument to audit exported primary JPEGs. To rebuild from the three original 3 × 2 contact sheets pass the source directory containing tops.png, bottoms.png and outer.png as the first argument and an optional output directory as the second. Crops are specific to this collection. The portal handles individual merchant uploads.

[English Devpost text](docs/DEVPOST.md) · [Timed script](docs/VIDEO.md) · [Design review](docs/review/result2.md) · [Interactive pilot model in Vietnamese](docs/pilot.html)


## Multi-piece try-on

Choose the desired look before opening Try on me. Office contains two pieces. Dinner adds the third. The active tab drives a sequential queue, bottom, top, outerwear and optional user-supplied accessories in selection order. Add one clean photo at a time from the experimental accessory section. The API does not guarantee accessory fidelity. All items count against server and session allowances. Each successful new layer costs one credit. Keep the tab open through completion. Stop after this piece prevents the next step from starting. If interrupted, keep the tab open. A pending step offers retrieval. A failure confirmed by the provider needs new consent and separate retry authorization. A submission with an uncertain outcome stays reserved and can only be reconciled against its original request.

The Worker downloads the completed bytes with manual redirect handling. It rejects non-200 or non-image replies. Transient network and HTTP 503 errors retry the same operation. The provider API key is never forwarded to the download URL. Generated images stay out of the public source and test artefacts.

## Interrupted previews

If a step was accepted and the network drops, keep the same tab open. Reopen the same combination and choose **Retrieve result**. The in-memory handle only polls the existing job, even when there are no starts left. It is lost on reload, closing the tab or clearing the associated images. A subsequent new run requires confirmation. Availability is checked against both the public pool and the visitor's session before submission. The estimate can change until the server reserves the remaining run. Optional review checkpoints hold the next submission. Deleting or replacing the photo unlinks active results across this browser session.
