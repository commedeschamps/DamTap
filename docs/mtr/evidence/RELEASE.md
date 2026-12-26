# Release verification

| Check               | Result                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository          | [Public DamTap repository](https://github.com/commedeschamps/DamTap), verified via GitHub.                                                                                                                                                             |
| Tested build        | `53497ac2f533f7755f9d700875a2642bede3db3e`, merged 26 December 2026.                                                                                                                                                                                   |
| Package parent      | `369fcff5fc3437b433cdd519a6afa5663a5003f4` (PR #20, PA2 documentation/evidence only).                                                                                                                                                                  |
| Candidate checks    | [Frontend, browser and repository security jobs](https://github.com/commedeschamps/DamTap/actions/runs/51950376423) and [backend verification](https://github.com/commedeschamps/DamTap/actions/runs/51950376413) passed for the tested build.         |
| Exact tag           | No local or remote `mtr` tag was found. The publication commands are distributed with the release candidate. Preserve an existing assessment tag if one appears.                                                                                       |
| LMS and course data | The supplied assignment was checked in full. Moodle did not expose the team’s deadline or instructor grouping. The separate Final Exam rubric was unavailable. Confirm these in the course and verify access from the assessor side after publication. |
| Privacy             | Inherited Git commit metadata contains non-noreply personal or university email addresses. The package excludes raw board exports and real account data. Resolve the history disclosure with the course staff before submitting.                       |

A redacted Gitleaks scan of the release parent's reachable history passed
with no detected secrets. The review used the existing recorded tests
because the package changes assessment files only. The final PDF report has nine pages.
