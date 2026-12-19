# BriefReady technical evaluation

18 December 2026 · Historical release assessment

The figures below describe this snapshot. They do not measure subsequent local changes. See the [roadmap](roadmap.md) for release criteria.

The current production extraction pipeline passed both explicit-deliverable targets on the frozen synthetic set. All 100 requests matched the local grammar. The earlier 35 Groq results were excluded because their extraction fingerprint differs. A complete Groq-only score remains unavailable.

## Verification results

| Check | Result | Scope |
| --- | --- | --- |
| Targeted unit tests | 219 passed | 137 extraction, 36 brief, 19 analysis API, 17 impact, 1 frozen fixture integrity, 3 local account, 6 mocked cloud authentication |
| Production browser suite | 34 passed, 1 skipped in 20.5 seconds | Chrome with isolated account storage. The live Groq scenario was skipped. |
| Build and source checks | Passed | Production webpack build, TypeScript, ESLint and Git whitespace check |
| Keyboard journey | Passed after correction | The guest recovery checkbox initially intercepted Tab in four viewport cases. Moving it after the submit button restored the original keyboard path. |
| Guest recovery | Passed | Explicit opt-in, manual edits restored after refresh, saved copy removed on opt-out |
| Supabase public API | Passed | Confirmation enabled. Anonymous SELECT denied with HTTP 401 for profiles, requests, versions and deletion markers. No rows retrieved. |
| Database isolation | Passed | Two temporary owners in a rolled-back transaction. Duplicate writes, foreign reads and deletes, and stale saves checked. |
| Cloud-mode app | Negative checks passed | Anonymous request save returned 401. Mobile reset form rejected mismatching passwords and an invalid link. |
| Authenticated sessions | Pending | No confirmed cloud test credentials. Successful email delivery, actual password change, session invalidation and cross-session history need a controlled mailbox. |

## Round 2 commitments

1. **Extraction reliability** — Evidence must match the source. Background and reference-only statements, exclusions and client-provided materials receive extra checks. Equivalent feature phrases share a key only for recognised patterns. User roles and other qualifications can change meaning. The frozen-set score below covers these targets for the tested wording.
2. **Estimation readiness** — The 20-finding browser scenario passed priority changes, linked decision counts, acceptance and reopening. The browser scenario uses a controlled analysis response.
3. **Reply revisions** — Earlier answers remain visible. The review preview supports automatic and manual links. Tests cover changed schedules, restored checklist eligibility after fresh review, and chains with cycles. A reviewer can override a proposed link.

The new rules flag several incompatible meanings such as anonymous submissions versus mandatory names or public versus restricted access. They rely on wording and explicit prerequisites. A paraphrase can be missed, an ambiguous reference can be linked incorrectly, and a change warning is not proof of a contradiction.

## Extraction evidence and latency

[Machine-readable results](../fixtures/requests/evaluation-results.json) include the fixture hash, extraction fingerprints, omissions, timings and failed retry. The configured provider was openai/gpt-oss-20b throughout.

| Measurement | Frozen set | Independent wording before fixes |
| --- | --- | --- |
| Completed | 100/100 | 6/6 |
| Local / Groq requests | 100 / 0 | 1 / 5 |
| Matched | 310/320 exact evidence, status and category matches each | 15/18 distinct labelled checks |
| Explicit deliverables | 250/250 recalled, 0 unsupported confirmations, 0 duplicate matches | 10/12 distinct deliverable checks |
| Failures | 0 | 0 |
| Extraction p50 / p95 | 0.495 / 1.425 ms | 1,217 / 1,509 ms |

The frozen set uses repeated imperative templates across industries. Its structure was inspected before developing the local parser. Results measure the application on these templates. They cannot establish provider accuracy or network latency. The independent scorer checks distinct findings with labelled anchors, category and status. Its definition differs from the frozen scorer.

### Omission investigation

- Frozen rows 4, 14, 24, 34, 44, 54, 64, 74, 84 and 94 all contain an unclear preference with the exact source word “modern”. The label spans “Keep it modern”. The parser isolates the adjective and the strict scorer requires the whole instruction. All ten remain counted as misses. No explicit deliverable was omitted.
- Historical row 35 lacked “Exclude registration” in the saved draft. The old pipeline had no independent recovery for skipped standalone exclusions. The retained draft cannot identify which provider pass omitted it. The current run recovers the constraint.
- Bakery omitted the second noun phrase “cake gallery” after a shared verb. The original evidence did not include a second verb. Recovery now splits recognised coordinated features.
- Sports grouped “Scoreboard” and “team roster” in one finding, which could satisfy only one check. It also treated “Skip live streaming” as a missing dependency. The fix separates the two items and restores the explicit exclusion.
- Both regression cases passed with simulated provider findings. A fresh run after the fixes completed 2/6 requests with 6/6 checks matched before HTTP 429 (864 seconds). This run is incomplete and kept separate. Once used for fixes these cases serve as regression examples.

## Readiness and revision checks

The analysis API returns an estimation object with the total, unresolved count, readiness, blocker count and individual reasons, questions and affected requirement IDs. Unresolved dependencies outrank development details. Changes recompute the estimate from active decisions. Failed responses produce status counts and latency in server logs without request text. Counts reset on process restart.

A regression test accepted weekly, daily, monthly and yearly schedules in succession, then reopened the original decision and verified linked invalidation. The UI displays requirement history and compares active and saved versions. When manual edits become stale the editor keeps the text for reference while generated exports use the current review.

## Reproduction

Use Node 24 and install the locked dependencies. Follow [cloud setup](cloud-release.md) for the environment. The targeted commands below omit the fixture integrity test. Run npm test for the complete offline suite. Keep live Groq test flags disabled.

```sh
npm run typecheck
npm run lint
npx vitest run tests/unit/brief.test.ts tests/unit/analysis.test.ts tests/unit/impact.test.ts tests/unit/account-recovery.test.ts tests/unit/analyse-route.test.ts tests/unit/cloud-auth.test.ts
npm run build
npm run test:e2e -- --workers=3
node --env-file=.env.local tests/cloud-access.mjs
```

To reproduce the frozen run use `TEST_ROUND3=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/round3.test.ts`. Use `TEST_HOLDOUT=1` with `tests/unit/generalisation.test.ts` for the six-request run.

## Release decisions

- Enable leaked-password protection if available and verify it in the Supabase dashboard. The security advisor flagged this setting. Review the authenticated write function after permission changes. Its privileged access is intentional for atomic saves. Deletion markers have no direct client policy.
- Allow the recovery callback, configure email delivery and exercise a real reset. Follow up with the separate authenticated history test. Never include credentials in reports.
- Test a clean hosted build with representative provider capacity. Run the [five-person pilot](../REVIEW-PILOT.md) and record unaided completion and time differences. No genuine participant results are available yet.
- Review the [architecture and database diagrams](architecture.md) when changing storage or session handling.
