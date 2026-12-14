# Testing the business case

The buyer hypothesis is an independent multi-label retailer with product data rights, one checkout, a returns feed and enough eligible traffic. A merchant pays for merchandising, fit logic and support with a capped preview allowance. The sponsor's event credits are never sold. [API pricing](https://clothsyai.fabricvton.com/docs/api/endpoints/account) requires a quote. There is no quote, paying partner or validated uplift yet.

## Underwriting example in USD

Assumptions per store per month. $79 fee, $15 direct service, 240 completed garments, trial price ceiling $0.12 per completed layer. Two different tops on the same bottom take three distinct layers and at full usage allow 80 complete sessions. The service contribution would be $35.20 or 44.56% before customer acquisition, engineering, fixed cost and taxes. At $1,500 fixed overhead, the same assumptions require 43 paying stores. Ten would leave a $1,148 shortfall. At $0.20 per layer the store contribution falls to $16 or 20.25%. The 40% target requires no more than $0.135 per layer. The lower $0.12 negotiating threshold leaves headroom. Include minimum purchase commitments in the effective price.

With a $20 retailer contribution per incremental retained order and unchanged basket economics, four additional retained orders cover the fee. With 2,000 eligible shoppers that translates to $0.0395 contribution gain per eligible shopper. At 5% uptake, twenty of 100 requested three-step sessions would go unserved. Treat this as product performance and log it. [Offline calculator in Vietnamese](pilot.html).

## Pilot prior to commercialization

1. Interview five retailers. Ask for anonymized SKU size tables, inventory update cadence, margin after returns, traffic and return window. Require a written commercial API quote, appropriate image rights and at least two paid pilot commitments before investing in sales. Reject multi-merchant attribution until first-party tracking works.
2. Run counterbalanced tasks with consenting adults against ordinary catalogue browsing. Give the same inventory and budget. Measure time, budget compliance, one-change accuracy, wrong-size flags, completion including failures, and abandonment. Separate AI fidelity review from measured garment fit.
3. For the store experiment assign each eligible shopper once before exposure. Record anonymous assignment, eligibility, stock snapshot, constrained plan, completed layer count, failure or cap, handoff, order lines, discounts, cost of goods, fulfilment and returns. Join through the store's own pseudonymous ID. Never include photos, raw chat or body measurements. This event join is a pilot specification, not active tracking in the demo.
4. Primary retailer endpoint is merchandise contribution after each delivery's return window per eligible shopper, including zero orders. Deduct the bundled platform fee per eligible shopper once. The vendor pays for inference out of that fee. Deduct paid layers and service cost on the vendor ledger only. Compare the randomized arms by intention to treat. Calculate sample size using pilot variance, 80% power and the break-even effect plus a prespecified margin. At equal allocation a normal approximation is 2 × (1.96 + 0.84)² × variance / detectable difference² shoppers per arm. Simulate allowance exhaustion at actual arrival rates. If traffic is insufficient, use interviews and usability evidence only.
5. Fix the horizon and return lag in advance, cluster by shopper and account for store effects. Advance only if the lower 95% confidence bound exceeds fee per eligible shopper, quality guardrails hold, supplier terms permit the model and the retailer renews. If the upper bound falls below the fee, stop. Inconclusive evidence cannot support an uplift claim.



[Offline audit schema and test design](PILOT-AUDIT.md)
