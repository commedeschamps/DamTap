# MTR evidence reconciliation

Candidate source is `53497ac2f533f7755f9d700875a2642bede3db3e`. PA2 used
`0c762861b04f8dbfa64325e0c58d0f9961442ceb`. GitHub records merged PRs
[#18](https://github.com/commedeschamps/DamTap/pull/18) and
[#19](https://github.com/commedeschamps/DamTap/pull/19) between these revisions.
Both [frontend CI](https://github.com/commedeschamps/DamTap/actions/runs/51950376423)
and [backend CI](https://github.com/commedeschamps/DamTap/actions/runs/51950376413)
passed on the candidate.

## Board reconciliation

The archived YouTrack API backup was captured on 24 October 2026 at 00:52 (Astana time),
before the October synchronisation. It contains 19 issues: 10 Submitted, 8 In Progress
and 1 To be discussed. The later 24 October board PDF shows 20 issues, including 12 Fixed.
The December worksheet describes those 20 records and gives separate recommendations
for changes. Its Observed State column contains 12 Fixed, 5 In Progress and 3 Submitted.

The tables share 18 existing issue IDs. DAM-12 occurs only in the API backup. DAM-49 and
DAM-50 occur only in the worksheet. These gaps describe source coverage and do not prove
that an issue was created or deleted between snapshots.

| YouTrack issue                                       | Worksheet mapping | October API backup | December worksheet    |
| ---------------------------------------------------- | ----------------- | ------------------ | --------------------- |
| [DAM-1](https://damtap.youtrack.cloud/issue/DAM-1)   | FOUND-05          | In Progress        | Fixed                 |
| [DAM-3](https://damtap.youtrack.cloud/issue/DAM-3)   | PA2-03            | In Progress        | In Progress           |
| [DAM-4](https://damtap.youtrack.cloud/issue/DAM-4)   | FOUND-01          | Submitted          | Fixed                 |
| [DAM-5](https://damtap.youtrack.cloud/issue/DAM-5)   | FOUND-03          | In Progress        | Fixed                 |
| [DAM-6](https://damtap.youtrack.cloud/issue/DAM-6)   | FOUND-11          | In Progress        | In Progress           |
| [DAM-7](https://damtap.youtrack.cloud/issue/DAM-7)   | DB-01             | In Progress        | In Progress           |
| [DAM-8](https://damtap.youtrack.cloud/issue/DAM-8)   | FOUND-08          | Submitted          | Fixed                 |
| [DAM-9](https://damtap.youtrack.cloud/issue/DAM-9)   | FOUND-09          | Submitted          | Fixed                 |
| [DAM-10](https://damtap.youtrack.cloud/issue/DAM-10) | FOUND-06          | In Progress        | Fixed                 |
| [DAM-11](https://damtap.youtrack.cloud/issue/DAM-11) | FOUND-07          | Submitted          | Fixed                 |
| [DAM-21](https://damtap.youtrack.cloud/issue/DAM-21) | AUTH-01           | Submitted          | Submitted             |
| [DAM-22](https://damtap.youtrack.cloud/issue/DAM-22) | PART-01           | In Progress        | In Progress           |
| [DAM-23](https://damtap.youtrack.cloud/issue/DAM-23) | BE-02             | Submitted          | Submitted             |
| [DAM-25](https://damtap.youtrack.cloud/issue/DAM-25) | RES-01            | Submitted          | In Progress           |
| [DAM-29](https://damtap.youtrack.cloud/issue/DAM-29) | FOUND-04          | To be discussed    | Fixed                 |
| [DAM-30](https://damtap.youtrack.cloud/issue/DAM-30) | FOUND-02          | In Progress        | Fixed                 |
| [DAM-36](https://damtap.youtrack.cloud/issue/DAM-36) | PRICE-02          | Submitted          | Submitted             |
| [DAM-45](https://damtap.youtrack.cloud/issue/DAM-45) | FOUND-10          | Submitted          | Fixed                 |
| [DAM-49](https://damtap.youtrack.cloud/issue/DAM-49) | FOUND-12          | Absent from backup | Fixed                 |
| [DAM-50](https://damtap.youtrack.cloud/issue/DAM-50) | FOUND-13          | Absent from backup | Fixed                 |
| [DAM-12](https://damtap.youtrack.cloud/issue/DAM-12) | No worksheet row  | Submitted          | Absent from worksheet |

The proposed import is a separate 58-row file with 43 marked Fixed and 15 Open.
MTR-01 through MTR-04 are proposed Open entries with no verified live issue IDs.
The one shared task ID is PA2-03. The worksheet maps it to the existing workflow
diagram issue DAM-3. The import describes a broader architecture package that
explicitly references DAM-3. Preserve the existing issue and link it to the
architecture work if a separate item is needed. The shared ID does not identify
two independent completed tasks.

The authenticated live board was unavailable. The archived states and the
worksheet establish a comparison, while current status, assignments and import
execution remain unverified. The merged [reservation lifecycle PR #7](https://github.com/commedeschamps/DamTap/pull/7)
provides later implementation evidence for DAM-25. It does not record its acceptance date.

Source files:

- `damtap_backup_20261024_005229.json`, archived API response, 24 October 2026 in Astana.
- `DamTap_YouTrack_Evidence_ProbPeriod1.pdf`, board archive, 24 October 2026.
- `DamTap_Existing_Issue_Updates_v3.csv` and `DamTap_YouTrack_Import_v3.csv`, 26 December 2026.
- `DamTap_Git_Commit_Register_v3.csv`, cross-reference, 26 December 2026.

## Delivery measures

[Delivery observations](delivery-observations.csv) contains the dated PR periods
and the issue IDs used in the comparison.

**Integration throughput.** We counted unique pull requests marked merged in
GitHub and cross-checked their dates against the first-parent history of the
tested main revision. We grouped the December merge dates in Monday–Sunday
periods using Astana time. The last period is partial.

| Period                        | Merged PRs | Pull requests                                                                                                      |
| ----------------------------- | ---------: | ------------------------------------------------------------------------------------------------------------------ |
| 7–13 December 2026            |          7 | [#2](https://github.com/commedeschamps/DamTap/pull/2) to [#8](https://github.com/commedeschamps/DamTap/pull/8)     |
| 14–20 December 2026           |          5 | [#9](https://github.com/commedeschamps/DamTap/pull/9) to [#13](https://github.com/commedeschamps/DamTap/pull/13)   |
| 21–26 December 2026 (partial) |          6 | [#14](https://github.com/commedeschamps/DamTap/pull/14) to [#19](https://github.com/commedeschamps/DamTap/pull/19) |

That gives 18 merges over the observed December period and an average of six per
complete week, calculated as (7 + 5) ÷ 2. The two post-PA2 merges were sign-in
compatibility changes. Merge count measures code integration.

**Completed-task throughput.** We matched the 00:52 API backup to the later
YouTrack board capture on 24 October. All 18 shared IDs were unresolved in the
backup and eight were unresolved in the later capture. Ten moved to Fixed:
DAM-1, DAM-4, DAM-5, DAM-8, DAM-9, DAM-10, DAM-11, DAM-29, DAM-30 and DAM-45.
DAM-49 and DAM-50 were already Fixed when first seen in the later capture,
so we excluded them from the transition count. DAM-12 is absent from the later
capture and is also outside the cohort. This is a retrospective two-snapshot
comparison of board states. Exact closure times, work dates and later acceptance
events are outside the available evidence.

**PA2 planned burndown.** The planned hours remaining at W4–W10 were 68, 60, 48,
36, 22, 10 and 0, derived from the six allocations of 8, 12, 12, 14, 12 and 10
hours. W6–W10 carry 60 hours of the original estimate. That figure is a
baseline allocation. We will revise the working forecast after staging rehearsal.

**Retrospective delivery and financial measures.** See the [v4 calculation
record](RETROSPECTIVE_METRICS.md) for reconstructed weekly velocity, product
backlog burndown, the PA2 effort baseline and the conditional internal W5
earned-value calculation.

## Prototype coverage

The PA2 coverage measure gives each of the eleven requirements equal weight.
Six were counted as verified in the assessed environment.

| Requirement | Capability                  | Basis                                                                   |
| ----------- | --------------------------- | ----------------------------------------------------------------------- |
| FR-01       | Catalogue and offer detail  | PA2 tests and candidate browser search                                  |
| FR-03       | Dynamic quote and markdown  | PA2 pricing checks and candidate change from 780 to 800 KZT             |
| FR-04       | Reservation and retry       | PostgreSQL stock competition and keyed replay                           |
| FR-05       | Cancellation and pickup     | PostgreSQL cancellation check and browser pickup                        |
| FR-07       | Restaurant pickup reporting | PA2 partner reporting coverage                                          |
| NFR-01      | Price and data integrity    | PA2 constraints and candidate confirmed price retained through handover |

FR-02, FR-06 and NFR-02 still need staging checks. NFR-03 and NFR-04 still
need accessibility and staging performance validation. See
[PA2 requirements and results](../../pa2/DamTap_PA2_Report.pdf), pp. 2 and 5–10.

## Browser evidence

The candidate run followed the same synthetic reservation through search, OIDC
sign-in, reservation and pickup. It confirmed 780 KZT, checked that the public
quote rose to 800 KZT after inventory fell, then verified the collected booking
still stored 780 KZT. The [run log](mtr-journey-run.txt),
[replay patch](mtr-journey.patch) and [pickup screenshot](mtr-pickup.png) come
from the existing verification. PA2 interface captures are identified separately
in the report.

## Booking sequence verification

The keyed write method in [ReservationService](https://github.com/commedeschamps/DamTap/blob/53497ac2f533f7755f9d700875a2642bede3db3e/backend/src/main/java/kz/damtap/backend/reservation/ReservationService.java#L46-L97)
first looks up the buyer and key inside the transaction, then repeats the same
lookup after acquiring the offer lock. A hit with the same offer, quantity and
expected price returns the stored reservation. A different payload gives
`IDEMPOTENCY_KEY_REUSED` (409). On a miss, the transaction checks stock, quota and
price before storing the confirmed price and stock change. A stale expected
price gives `PRICE_CHANGED` (409). The controller returns 201 for both an accepted
new booking and a matching replay.

A collision across different offer locks can still hit the unique buyer-and-key
constraint. [ReservationCommands](https://github.com/commedeschamps/DamTap/blob/53497ac2f533f7755f9d700875a2642bede3db3e/backend/src/main/java/kz/damtap/backend/reservation/ReservationCommands.java#L17-L28)
catches the integrity error after the failed transaction has rolled back and
then reads the winner. A matching winner returns the receipt, a mismatched
winner conflicts, and an absent winner leaves the original error in place.
The figure shows the keyed route used by the Next.js buyer flow.
