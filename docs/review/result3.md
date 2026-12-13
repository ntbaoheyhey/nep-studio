## As-is assessment

**7.0/10 — polished, differentiated, technically credible, commercially unproven.**

Nếp’s strongest idea is optimizing two outfits around one change while counting shared purchases once. Combining ownership, sizing, styling constraints and render reuse gives it genuine technical substance. Exhaustive search across 18 garments is modest computationally.

- **Desktop** has excellent visual hierarchy, restrained typography and convincing fashion direction.
- **Mobile** hides the central economic decision below the fold. The shopper sees Try on me before discovering what dinner costs.
- **Compare** communicates the visual transformation beautifully. The competing totals and render statistics complicate the purchasing decision.
- **Fit** offers unusually transparent recommendations. Chart compatibility remains an approximation of physical fit.

The two editorial images establish aesthetic potential. They provide no evidence of Clothsy accuracy. Automated tests establish implementation confidence, while real latency, visual fidelity and commercial impact remain unknown.

## Development potential

Scores reflect each proposed product after successful implementation. Commercial testability is scored separately from the equally weighted judging average.

| Option | Tech | Design | Impact | Originality | Average | Commercial |
|---|---:|---:|---:|---:|---:|---:|
| Existing | 7.5 | 8 | 5 | 7.5 | **7.00** | 7 |
| A | 7.5 | 7 | 5.5 | 6 | **6.50** | 6.5 |
| B | 9 | 9 | 8 | 9 | **8.75** | 8.5 |
| C | 7.5 | 8.5 | 7 | 7 | **7.50** | 8 |

**None passes. Develop B.**

A adds familiar engagement features and distracts from the distinctive decision. C creates a useful, privacy-conscious handoff, although campaign codes alone cannot establish incremental sales.

B makes constraint recovery and paid preview decisions tangible. Its impact design falls short because constructed impossible cases cannot establish how frequently genuine shoppers encounter recoverable failures.

### Changes needed for B to pass

1. Show **Add blazer +865.000 ₫ · Both looks 1.905.000 ₫** above the mobile actions for this example. Separate cheaper alternatives clearly.
2. Measure failure prevalence across all eligible sessions. Randomize rescue versus ordinary failure handling and compare successful, constraint-valid purchases.
3. Require explicit continuation before each additional paid layer. Enforce server-side spending limits and duplicate-request protection. Keep photos private.

## Open gates for an actual win

- Demonstrate consenting-adult Clothsy trials with median and p95 latency, cache conditions, failure rates and independently reviewed garment and identity fidelity.
- Verify correct rescues, honest no-solution outcomes and avoided preview expenditure.
- Establish incremental retailer contribution after returns, processing and inference costs.

B has the strongest competitive direction. Winning credibility depends on real integration evidence and measured shopper value.