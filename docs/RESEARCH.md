# What to build for HackTheFashion Global ’26

Research cut 13 December 2026. Sources are linked at the point of use. Product descriptions below are published claims. No competitor conversion rate or output quality was measured.

## Constraints that change the design

- [Official rules](https://hackthefashion-global-26.devpost.com/rules) govern conflicts. The submission period runs 8 Dec at 09:00 UTC to 31 Dec at 23:45 UTC. The [overview](https://hackthefashion-global-26.devpost.com/) timer encodes 17:00 EST, 22:00 UTC on 31 Dec, or 05:00 in Vietnam on 1 January. Use 22:00 UTC as a hard operational ceiling. Submit by 30 Dec. Keep judging access free through 8 Jan 2027.
- Stage one checks theme and a working integration. After that technology, design, impact and idea carry equal weight. Technical work breaks ties. The overview mentions try-on speed and accuracy. Demonstrate both. The overview restricts entry to students and excludes companies, while the rules allow adults and organisations. Confirm the representative and eligibility with the organizer, avoid relying on conflicting prize totals. Individuals must meet majority, location, conflict and other conditions. Review the publicity licence and original work obligations before entering.
- The overview asks for a licensed repository, English materials, screenshots, access, a representative and a public 1–3 minute video on YouTube or Vimeo showing the target device and how Clothsy works. Exclude unlicensed logos, music and any minor. The key form is on [Resources](https://hackthefashion-global-26.devpost.com/resources). Allow 96 hours even though that page says 24. One team allowance is advertised as 100.
- [API introduction](https://clothsyai.fabricvton.com/docs/api), [create](https://clothsyai.fabricvton.com/docs/api/endpoints/create-try-on), [account](https://clothsyai.fabricvton.com/docs/api/endpoints/account). A completed garment costs one credit. Bearer server only. Use a unique 8–128 character idempotency key per logical job, reused on transient errors. One garment per call. Concise English description up to 120 characters. Layer order and detailed title advice are project priors from the supplied reference client and brief. No vendor quality guarantee for chaining.
- [Limits](https://clothsyai.fabricvton.com/docs/api/errors) and [polling](https://clothsyai.fabricvton.com/docs/api/endpoints/get-try-on) differ on poll ceilings. Stay under the tighter 60 account polls/minute and 30/job, 12 starts and 30 uploads/minute. Use asynchronous calls. The introduction and limits also differ about the synchronous timeout. Respect Retry-After. Expiring result links are unsuitable for a showcase.
- [Upload guide](https://clothsyai.fabricvton.com/docs/api/images) specifies JPEG/PNG, 4 MB each, about 1600 pixels on the long edge. No fixed aspect ratio is prescribed. Use plain backgrounds and one complete front-facing item. The API upload id lasts 24 hours, uploaded files up to 35 days. [Terms §5](https://clothsyai.fabricvton.com/tos) separately specify 90-day review copies including result and product since 28 November. Only consenting adults with image rights. Preserve original [AI labels](https://clothsyai.fabricvton.com/docs/api/ai-label) in file, caption and alt. Keep local erasure distinct from vendor deletion. Free event credits cannot be sold. [Published widget prices](https://clothsyai.fabricvton.com/pricing) do not establish an API quote.

## Competition and the bar for differentiation

| Observed public proposition | Implication |
|---|---|
| [Try It On](https://chromewebstore.google.com/detail/try-it-on/fjfmejmaamknohangeelijnpcgfohcmj) offers hover try-on and a return to the product. [LooksyAI](https://chromewebstore.google.com/detail/looksyai-ai-virtual-try-o/bcojapkcjmcgclhcpfgooadoknohgfnk) describes cross-store previews and comparisons. | A photo and a buy button already exist. |
| [Google](https://blog.google/products-and-platforms/products/shopping/google-shopping-ai-mode-virtual-try-on-update/) described personal-photo try-on at Shopping Graph scale. [Whering](https://whering.co.uk/) supports styling owned clothes. | Competing on sheer range or a wardrobe alone is weak. |
| [True Fit](https://www.truefit.com/) describes size guidance informed by purchase and return outcomes. | A chart matcher must disclose conflicts and uncertainty. A generated photo cannot predict comfort. |

[Groq](https://console.groq.com/docs/rate-limits) listed 30 RPM, 1,000 RPD, 8K TPM and 200K TPD for gpt-oss-20b on the free table. [Gemini](https://ai.google.dev/gemini-api/docs/pricing) distinguishes free and paid data use. Quotas vary. Keep a local bilingual interpreter with visible constraints, clarification, fixed chips and a finite inventory. No shopper data or keys are required by a language model.

## Excluded pitch claims

| Claim in initial brief | Check and decision |
|---|---|
| 31% revenue, 369% AOV | [Envive](https://www.envive.ai/post/average-order-value-aov-boost-statistics) leads to [Barilliance](https://www.barilliance.com/personalized-product-recommendations-stats/). The maximum attribution across 300 vendor customers and association among users engaging with recommendations are different quantities. Neither establishes incremental outfit revenue. Drop. |
| Nearly half of hesitant fashion shoppers leave | [Envive](https://www.envive.ai/post/fashion-brand-conversion-statistics) via [3DLook](https://3dlook.ai/content-hub/average-conversion-rate-for-fashion-ecommerce/) refers to help for general shoppers. No measured departure rate for that segment. Drop. |
| 4.2% revenue and 25% basket uplift, Review Team | No identifiable original study with cohort and controls verified. Drop. |
| 53% of returns, Madan | No traceable matching denominator and study verified. Drop. |
| 81% of transactions, 1.2% mobile vs 1.9% desktop | Envive cites a dead Salesso page and a [separate compilation](https://bestcolorfulsocks.com/blogs/news/fashion-conversion-rate-e-commerce-statistics). No comparable cohort established. Drop. |

No observed commercial outcomes yet. Use testable costs, measured interaction evidence and a named buyer hypothesis.
