# Project performance calculations

**Reporting cutoff:** 26 December 2026, Asia/Almaty. The original PA2 delivery
plan remains 68 person-hours for W5–W10.

## Methodology

We grouped reachable implementation commits by deliverable and credited each
item once at its dated implementation or integration marker in the existing
register. Merge links can corroborate multiple items and carry no extra
points. We estimated person-hours from the scope of implementation, review
and verification, and used Fibonacci points for complexity, dependencies
and testing. Neither the hours nor the points came from time logs or sprint
records. We sized remaining work on the same scale. For the conditional
direct-cost model, we allocate budget by PA2 planned-hour share and credit
an internal milestone in full at its checkpoint. We exclude estimated labour
and keep academic acceptance separate.

## Weekly delivery and backlog

| Measure                                                     |                                    Result |
| ----------------------------------------------------------- | ----------------------------------------: |
| Unique delivered items                                      |                                        20 |
| Unique mapped task IDs and reachable implementation commits |                        62 IDs, 97 commits |
| Estimated historical effort                                 |                          422 person-hours |
| Retrospective delivered points                              |                                       163 |
| Complete Monday–Sunday weeks, 19 Oct–20 Dec                 |        129 points ÷ 9 = 14.33 points/week |
| Partial week, 21–26 Dec                                     |            34 points in six calendar days |
| Mean over all observed periods                              |            163 ÷ 10 = 16.30 points/period |
| Initial reconstructed product scope                         | 163 delivered + 42 remaining = 205 points |
| Additional work made explicit at the 26 Dec reconciliation  |                                 +6 points |
| Revised scope and remaining work                            |                   211 total, 48 remaining |

The [work-item register](retrospective-work-items.csv) has no duplicate item
names, mapped IDs or implementation commits. Related milestones cover
different delivery stages. For example, the original API, later reservation
lifecycle and merchant pickup represent distinct increments. The dataset
retains the original estimates for team approval. Zero-point weeks are weeks
without a completion marker.

The [weekly calculations](retrospective-weekly.csv) use
`remaining = initial scope + cumulative scope additions − cumulative completed`.
The 205-point opening level is a reconstruction with hindsight. The
[remaining backlog](remaining-backlog.csv) adds the unresolved portion of W5
and W6–W10 without counting the delivered prototype work again. The two
3-point additions are board sign-off and MTR publication/access. They make
assessment work outside the PA2 milestone wording explicit at this cutoff.
The adjustment records when we included that work in this reconstruction.
Its original creation dates and historical backlog size are unknown. The
two late Logto fixes are already included in the delivered identity-provider
item. They carry no separate scope increment. Payments, delivery and
predictive pricing remain outside the tracked scope.

We reconciled the open import rows with the PA2 package, MTR evidence and
planned gates. The import's PA2 document tasks have corresponding evidence
in the PA2 report and traceability material. Standards and supervisor
follow-up sit with pilot verification, and formal closure and issue status
sit with board sign-off. MTR test results and v4 metrics are in this package.
The outstanding live review, board confirmation and publication are still
open. No YouTrack state or closure date was inferred from those artifacts.

## Plan, schedule and cost

The internal prototype walkthrough passed on time on 26 December. Formal
W5 acceptance and the Moodle calendar deadline require course access. W6–W10
retain their combined 60-hour planned allocation. Actual labour expenditure
and calendar variance in days are unavailable.

The team reports a direct budget of 80,000 KZT and 0 KZT spent. Direct
utilisation is 0%, leaving 80,000 KZT. The PA2 report identifies milestone
hours and financial risk exposure. It does not tie the 80,000 KZT to W5–W10.
Official BAC, PV, EV, CV, SV and SPI therefore remain unverified. AC is a
team-reported direct expenditure, without a per-milestone allocation.

The table applies only **if** the direct budget covers the PA2 W5–W10
scope and an internal prototype completion earns the W5 milestone weight.
W5 includes assessment activities beyond that internal gate. The model uses
an end-of-W5 status point and exact arithmetic before rounding.

| Metric | Calculation                         | Conditional internal W5 result |
| ------ | ----------------------------------- | -----------------------------: |
| BAC    | Full PA2 direct budget              |                  80,000.00 KZT |
| PV     | BAC × 8/68                          |                   9,411.76 KZT |
| EV     | BAC × 8/68 for W5 internal delivery |                   9,411.76 KZT |
| AC     | Reported direct expenditure         |                       0.00 KZT |
| CV     | EV − AC                             |                  +9,411.76 KZT |
| SV     | EV − PV                             |                       0.00 KZT |
| SPI    | EV ÷ PV                             |                           1.00 |

CV is a result of applying modelled value to a zero-direct-spend checkpoint.
It does not measure savings or the cost of the team's labour. SV is in value
units. The separate assessment needs an accepted completion date and
calendar deadline to establish variance in days.
