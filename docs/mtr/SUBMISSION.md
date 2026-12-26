# DamTap Midterm Review v4

- [Word progress report](DamTap_MTR_Report.docx) and [supplementary PDF](DamTap_MTR_Report.pdf)
- [Public repository](https://github.com/commedeschamps/DamTap)
- [Tested prototype on 26 December 2026](https://github.com/commedeschamps/DamTap/tree/53497ac2f533f7755f9d700875a2642bede3db3e)
- [Project calculations](evidence/RETROSPECTIVE_METRICS.md),
  [open task board snapshot](evidence/remaining-backlog.csv) and
  [AI Use Statement](evidence/AI_USE.md)
- [Release and publication instructions](evidence/RELEASE.md)

The submission adds assessment materials to the same tested application
files. GitHub PR #20 added PA2 evidence after the tested revision. The
submission candidate builds on that documentation change.

## Internal compliance checklist

Based on Astana IT University's **Capstone Project (CP 2026), 6B06102 Software
Engineering — MTR: Midterm Review: Prototype Demonstration**, §§ 1–7.

| Official section | Requirement and location                                                                                                                                                                                                          | Status                                                                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| § 1              | Live prototype followed by individual questions.                                                                                                                                                                                  | Ready for live assessment.                                                                                                                                             |
| § 2              | All three names and responsibilities, report pp. 1 and 8. Same instructor group: one team upload. Different groups: individual uploads describing each student's contributions, with links to shared evidence.                    | Names and roles verified. Confirm Moodle grouping.                                                                                                                     |
| § 3              | At least 25% working prototype, Word report, repository URL, exact `mtr` tag and AI Use Statement. Report pp. 1–4 and 8.                                                                                                          | Six of eleven equally weighted PA2 requirements verified (54.5%). Word and AI statement ready. Publish the tag and submit in Moodle.                                   |
| § 4              | End-to-end discovery, sign-in, booking and restaurant pickup. Report pp. 2–3 and the [recorded replay](evidence/mtr-journey-run.txt).                                                                                             | One matching buyer/operator reservation verified. Public quote 780 → 800 KZT. Confirmed price stayed 780 KZT through pickup.                                           |
| § 4              | Initial automated repository test results and reproduction. Report p. 5, [replay patch](evidence/mtr-journey.patch), [pickup screenshot](evidence/mtr-pickup.png) and [PostgreSQL test output](../pa2/evidence/poc-failsafe.txt). | Browser replay 1/1, PostgreSQL proof 3/3 and candidate frontend/backend CI passed.                                                                                     |
| § 4              | Weekly velocity, average, backlog burndown, schedule and cost variance, and scope. Report pp. 5–6 and [calculations](evidence/RETROSPECTIVE_METRICS.md).                                                                          | Retrospective series complete. On-time internal walkthrough. Direct spend reported. KZT variance model conditional on matching budget scope. Academic dates pending.   |
| §§ 4–5           | Repository state, current task board and updated risk register. Report pp. 7–8, [open backlog](evidence/remaining-backlog.csv) and [board reconciliation](evidence/EVIDENCE_RECONCILIATION.md).                                   | Repository evidence checked. The accessible snapshot records the current proposed queue. Confirm live YouTrack state and assignments.                                  |
| § 5              | Working scenario, initial tests, report, task board and risk register in the repository.                                                                                                                                          | Included in the release candidate and linked from this index.                                                                                                          |
| § 6              | Core functionality (15), technical reasoning (10), individual understanding (10), plan progress (5). Report pp. 1–7. Individual contributions and links on p. 9.                                                                  | Evidence prepared for all four criteria. Individual scoring and the live result belong to the assessors. The separate Final Exam oral rubric requires course access.   |
| § 7              | Instructor-set deadline, exact immutable tag, assessor access, absence of credentials and personal data, AI disclosure and real IEEE references. Report p. 8 and [release check](evidence/RELEASE.md).                            | Public repository and candidate links verified. Moodle deadline, final tag and uploads pending. Inherited Git author emails need a privacy decision before submission. |

## Contribution evidence

- **Rakhman Seidigali:** [buyer sign-in and booking](https://github.com/commedeschamps/DamTap/commit/3010d6c),
  [merchant workspace](https://github.com/commedeschamps/DamTap/commit/761f164),
  [buyer PR #11](https://github.com/commedeschamps/DamTap/pull/11) and
  [merchant PR #13](https://github.com/commedeschamps/DamTap/pull/13).
  [PR #14](https://github.com/commedeschamps/DamTap/pull/14) integrates the analytics timezone fix.
- **Rakhat Shomanov:** [dynamic markdown](https://github.com/commedeschamps/DamTap/commit/2677f1c),
  [booking lifecycle](https://github.com/commedeschamps/DamTap/commit/be7d6ee) and
  Logto fixes [PR #18](https://github.com/commedeschamps/DamTap/pull/18) and
  [PR #19](https://github.com/commedeschamps/DamTap/pull/19).
- **Alizhan Kenesbay:** [initial Spring API, persistence, booking and tests](https://github.com/commedeschamps/DamTap/commit/c95e52d4df9f645d428227c46201edba9ad7739e).
  The later concurrency and pickup work is shared prototype evidence.
- GitHub returned no submitted reviews on the sampled contribution PRs #7,
  #11, #13, #14 and #19. We cite authorship and merges where verified.

The PDF is a supporting copy. The official brief
requires the Word report for Moodle. Live questions remain individual.
