# Nếp — Two occasions, one change

## Elevator pitch

Going from the office straight to dinner? Keep the trousers you own. Nếp finds two outfits with one change, shows the remaining spend and explains your size for every label.

## Inspiration

A shopper standing in front of a mirror can try one top, keep the trousers and throw on a blazer. Shopping across labels online breaks that simple decision into separate tabs, size systems and baskets. Our question was how to put those decisions back together on a phone.

## What it does

Open the free sample wardrobe to see one top cover two occasions. Move the jacket to the earlier appointment if the evening dress code rules it out. With two available credits, the first AI option is a top and jeans. A fresh three-piece render requires three. Or start in the shop and select a product. Photograph one or two things you already wear or try a free sample wardrobe. Pair a tank with jeans and a cardigan to plan a second occasion around one purchase. Uploaded items are styled locally in Pair. Only catalogue items enter Studio’s full occasion solver. Compare each with the store selection or combine both when the categories fit. You can preview the pairings locally before deciding to share a portrait. Only the store item counts toward the bag. The stylist and Studio remain available separately.

Start with a piece you own or an empty calendar. Tell the bilingual stylist about the day, weather, constraints and budget. Nếp builds from 18 items across three fictional labels and five occasions. The one-change rule keeps the same bottom. Change the top or add or remove a layer. Owned pieces cost zero in the shopping list and shared pieces count once. If a budget is too tight the planner gives the minimum gap.

Ask “What if I skip this?” and Nếp removes the item from both searches, then shows a replacement basket or explains the constraint. If wearing the same outfit twice is a better option, you can choose it explicitly. If only one item breaks the fit or budget, Nếp can repair both outfits with a single substitution.

Check the numbers behind each size against the label’s body chart. Overlapping ranges use your fit preference, missing measurements prompt a question and conflicts stay visible. The final handoff opens the label’s demo product page with your selected size.

## Track and value

**Try-On Commerce.** The endpoint is a purchase decision for a specific product, in a specific size, at a known combined price. A multi-label retailer could test this flow against a normal product page using retained contribution per eligible shopper after returns. No revenue lift has been measured.

## How we built it

React and Vinext render a mobile-first experience on a Worker. The stylist interprets Vietnamese or English locally. A deterministic planner enumerates compatible pieces, checks pins and budgets and ranks exact one-change pairs. D1 stores bounded reservations and supplier submissions. Catalogue boards and AI campaign portraits are explicitly labelled.

An adult shopper can opt into live Clothsy AI rendering. The server uploads a metadata-stripped photo, submits one garment with a descriptive English title and polls for completion. Nếp reserves capacity for the remaining steps together. One confirmation starts the ordered queue. Optional checkpoints let you inspect a result before another submission. Every layer uses the completed image from the preceding step. Inspect the original and previous step, stop on visible problems and export local timings without photos. We reuse matching intermediate images in the browser. Bottom and top followed by one added jacket need three distinct stages, versus five in two independent chains. That is a count of planned requests, not measured latency or a fit prediction.

## Judging criteria

- **Technological implementation.** Independent enumeration verifies all 360 single-item deletions across 20 ordered occasion pairs. Stable job keys, queue timing, shared intermediate results and separate event allowances manage a scarce API.
- **Design.** A single toggle changes the occasion, the shopping list counts unique purchases, and shoppers can inspect fit evidence before sharing a photograph.
- **Potential impact.** Joint planning satisfied the exact change and budget rules in 1,272 of 1,600 constructed cases. A greedy baseline that first locks its cheapest outfit and then enforces the exact same change rule found 811. In 461 additional constructed cases the joint solution unlocked a feasible purchase. Among the 811 common cases, joint buying was cheaper in 39 and tied in 772. A stricter [availability check](availability-benchmark.json) tried three low-cost starting points from each end of the schedule. Joint planning found 561 solutions to its 640 hypothetical scenarios, versus 555 for that heuristic. The minimum prices tied on all 555 shared solutions. These comparisons show a way to find more feasible outfits. Shopper outcomes remain unmeasured.
- **Quality of the idea.** A packing constraint doubles as a rendering optimization. Keeping a bottom in both looks means the second request chain can reuse it. We show the cost of limiting a change instead of assuming the convenient option is cheaper.

## Challenges and lessons

Choosing the cheapest first outfit can lock the shopper into a costly second one. Joint search avoids that trap. Equally important, a compelling photo can encourage overconfidence about size. Separating the visual preview and the chart is part of the product.

## Development and testing disclosure

The application, catalogue, search and interface were created during the submission window. A separate local multi-garment test client informed the integration. Development used Codex and synthetic editorial assets. One observed live check reused a completed bottom, then returned the top in 24.078 seconds and the jacket in 23.116 seconds. The private images are excluded. With optional receipt recovery, a separate browser fixture retrieved the final step at zero remaining capacity after reload. Another interruption after the trousers allowed only the top to run after renewed consent. These checks used the actual request handler with a simulated renderer. This observation cannot establish cold latency or accuracy. The walkthrough file stops before a private upload. General visual fidelity, commercial impact and real-device latency remain open.

## Test it

[Open the studio](https://nep-one-change.doubledrum16.chatgpt.site) · [Source, licence and setup](https://github.com/ntbaoheyhey/nep-studio) · [Screenshots](https://github.com/ntbaoheyhey/nep-studio/tree/main/docs/screenshots)

Select an item and choose Pair with my clothes, or open Studio and try Office and Dinner, then Compare. Mark the trousers already owned. Ask for “Office then dinner under 1.5m, no skirts”. Open My fit. For live access only use your own adult photo after reading the processing notice. A limited testing allowance is separate from the public demo. No purchase is needed.

## Next steps

Validate retained garments and elapsed time with consenting adult participants. Connect one retailer’s approved catalogue, live inventory and first-party returns data. Test the shopping outcome before scaling.

