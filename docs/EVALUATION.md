# Earlier prototype assessment • 13 December 2026

The scores below describe an earlier Studio build. The current website includes additional shopping, recovery and personal wardrobe flows. Use the [current acceptance evidence](FIELD.md) for present behavior.

**The implementation cleared the prototype gate. Live human validation, award eligibility and real revenue have independent open gates.** The review panel here consists of fresh read-only Codex sessions. They received the saved briefs and, where indicated, browser screenshots and stated test results. They neither attended a live customer session nor represented the contest judges. No probabilities of winning have been estimated.

## Before and after

Every gate used a fixed four-score mean of 9.0 or higher and a minimum of 8.5 for each of the four dimensions and commercial testability. Design feasibility and the implemented product were reviewed separately. Candidate briefs changed as weaknesses were identified. These assessments are subjective and not a longitudinal measurement by the same reviewer.

| Review | What was graded | Outcome |
|---|---|---|
| [1](review/result1.md), [2](review/result2.md) | Initial concepts, then joint optimization | Best 8.85, then 9.10 for the proposed solution |
| [3](review/result3.md) | First working product | 7.00, weak mobile cost visibility and unproven impact |
| [4](review/result4.md) | Proposed single-piece recovery with randomized pilot | 9.00 design pass |
| [5](review/result5.md), [6](review/result6.md) | Working versions after repair and repricing | 8.25, then 8.60. Pricing and choice hierarchy needed work. |
| [7](review/result7.md), [8](review/result8.md), [9](review/result9.md) | Alternative price rules, then deletion of any purchase and re-solving | 8.90, 8.90, then 9.05 design pass |
| [10](review/result10.md) | Implemented product, browser screens, engineering and measurement evidence | 9.05 prototype pass. Technology 9.4, design 8.8, impact mechanism 9.2, originality 8.8. Commercial testability 8.7. |

The last reviewer noted dense comparison details and the need to label prices explicitly. The current UI scopes minimum spend to the one-change rule, handles singular counts and explains shared costs next to the comparison totals. A repeat is always opt-in. The shopper can undo a replacement.

## What the catalogue can prove

Run **node scripts/compare-plans.mjs** from the project root. [Output](fixture-comparison.json). The deterministic grid crosses 20 ordered pairs of different occasions, five measurement profiles including one unknown, four wardrobes and four spending limits. No distribution represents actual customers.

- Independently choosing a cheapest look for each occasion and de-duplicating spend fit the budget 1,326 times. Only 398 also met the exact transition constraint.
- Joint search found 1,272 solutions under both conditions. 328 had no compliant pair. This comparison measures how frequently an unconstrained algorithm happens to meet a constraint, not a conversion uplift.
- In 1,126 of those 1,272, an unrestricted choice cost less. Those choices can change several pieces or none. The rules comparison separates the cheapest distinct pair from the cheapest repeat and the cheapest exactly-one-change pair. No positive savings are assumed.
- Repeating one outfit met both contexts under budget in 1,384 fixtures including 112 without a feasible exact change. Another rule may be cheaper. The shopper must opt in before the chosen constraint changes.
- The deliberately most expensive candidate violated the cap in 1,260 solvable scenarios. One SKU replacement fixed 180. That is a stress condition, not the frequency of ordinary shopper recovery.
- Tests independently rebuild the catalogue after deleting each of 18 SKUs across all 20 ordered occasion pairs. They compare minimum spend, repeat tie counts and distinct looks. Cached preview steps count shared ordered prefixes. They do not measure whether a live provider will deliver an accurate picture.

## UI UX Pro Max

Used the [upstream skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/a1f412b4217817b7a6425351b3e8611aa1c4489e) and installed its Codex edition in the working checkout using **npx --yes ui-ux-pro-max-cli@2.15.0 init --ai codex --offline**. The local skill is optional and excluded from the app bundle. Queries covered editorial luxury fashion, e-commerce, minimal styling, focus visibility, progress indicators, modal focus and touch targets. The generic e-commerce palette was a weak fit. We kept the warm high-contrast editorial direction and applied the interaction guidance to focus return, sticky controls, touch sizing, first-screen prices and progressive disclosures. The precise price comparison layout was based on independent review because the search results had no direct match.

## Next evidence thresholds

A subsequent production test successfully completed the top and jacket from an existing trousers result. A physical device trial of both flows is still needed. Keep original files only with permission. Measure queue, end-to-end and per-stage times separately from human review. Use a blinded evaluation by another consenting reviewer for publishable outputs, with the rubric in [PLAN](PLAN.md). Do not call this work a validated revenue engine. See [commercial checks](BUSINESS.md) and the [submission checklist](SUBMISSION.md).
