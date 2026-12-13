# Nếp · One change, two occasions

Nếp helps a shopper plan an outfit around something they already own. Start with a piece or describe two occasions in English or Vietnamese. Keep the same bottom and change one top or add or remove a jacket. See what to pack and what the union of unowned pieces costs.

[Try the studio](https://nep-one-change.doubledrum16.chatgpt.site) · [Research](docs/RESEARCH.md) · [Decisions](docs/DECISIONS.md) · [Assets](docs/ASSETS.md)

## Try without credits

Switch Office to Dinner to see two labeled editorial images. Compare both looks. Open an item to mark it owned. Use My fit to enter body measurements in cm. Try 86 chest, 68 waist, 92 hips and a relaxed preference. Open the shopping list to follow each fictional label’s simulated handoff. Switch to VI and try “Đi làm rồi ăn tối dưới 1,5 triệu, không váy”. Catalogue boards are compositions. Live personal renders are marked Clothsy.

## Run with Node 24

Use a recent Node 24 and npm 10. No external account is required for the local studio.

~~~sh
npx -y -p npm@10.9.4 -c 'npm run install:ci'
npm test
npm run images
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_jobs.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_counters.sql
npm run dev
~~~

Run the migration once on a fresh checkout. Use npm start after building to use the migrated production preview. Hosted deployment applies the same SQL via Sites. The native project id is specific to this deployment. To fork onto Sites use your own project id. For a new production host set CATALOG_ORIGIN to its HTTPS origin, serving /img/*.jpg directly with no redirect.

## API and data flow

The Vinext Worker exposes /api/mode, /api/start, /api/poll, /api/erase and /api/brand. Set CLOTHSY_API_KEY only in server secrets, PUBLIC_LAYERS to your total public start allowance, JUDGE_CODE and RESERVED_LAYERS separately. Leave undefined to disable live calls. Tests use mock providers. The browser normalizes a consenting adult’s portrait to JPEG, drops camera metadata and requests one layer at a time. A server-validated catalogue id supplies the primary garment URL and English title. A finished image becomes the next person input, starting with bottoms. Try-on results illustrate appearance. The chart matcher handles size independently.

D1 caps starts globally, per session and by pool. A stable digest of session, input bytes and SKU/title prevents duplicate starts. Retrying an uncertain call keeps the same idempotency key. The tab holds original result blobs and shares matching prefixes across changes. Save original downloads the unmodified result. No photo storage in the app database. Local deletion drops the tab’s copies and invalidates upstream job references. Uploaded files may remain at Clothsy for 35 days, with separate review copies for up to 90 days under [its API terms](https://clothsyai.fabricvton.com/tos). Use only your own adult photo with consent.

The supplier form stores submissions for manual review in a separate D1 table. It does not publish to the live inventory automatically. Generated campaign images are clearly distinct from paid renders. The three labels, pricing, charts and shopping pages are demonstration data.

Software under [MIT](LICENSE). See [asset terms](docs/ASSETS.md).

