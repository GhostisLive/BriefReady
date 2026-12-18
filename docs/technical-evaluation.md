# BriefReady technical evaluation

18 December 2026 · Repository release assessment

**Verdict** — The local build passed the tested review and recovery journeys. Live extraction accuracy, cloud account recovery and pilot targets remain open. This report covers the implementation available today. No 100-request benchmark was run for this update.

## Verification results

| Check | Result | Scope |
| --- | --- | --- |
| Targeted unit tests | 212 passed | 133 extraction, 36 brief, 18 analysis API, 16 impact, 3 local account, 6 mocked cloud authentication |
| Production browser suite | 33 passed, 1 skipped in 33.4 seconds | Chrome with isolated account storage. The live Groq scenario was skipped. |
| Build and source checks | Passed | Production webpack build, TypeScript, ESLint and Git whitespace check |
| Keyboard journey | Passed after correction | The guest recovery checkbox initially intercepted Tab in four viewport cases. Moving it after the submit button restored the original keyboard path. |
| Guest recovery | Passed | Explicit opt-in, manual edits restored after refresh, saved copy removed on opt-out |
| Supabase public API | Passed | Confirmation enabled. Anonymous SELECT denied with HTTP 401 for profiles, requests, versions and deletion markers. No rows retrieved. |
| Database isolation | Passed | Two temporary owners in a rolled-back transaction. Duplicate writes, foreign reads and deletes, and stale saves checked. |
| Cloud-mode app | Negative checks passed | Anonymous request save returned 401. Mobile reset form rejected mismatching passwords and an invalid link. |
| Authenticated sessions | Pending | No confirmed cloud test credentials. Successful email delivery, actual password change, session invalidation and cross-session history need a controlled mailbox. |

## Round 2 commitments

1. **Extraction reliability** — Evidence must match the source. Background and reference-only statements, exclusions and client-provided materials receive extra checks. Equivalent feature phrases share a key only for recognised patterns. User roles and other qualifications can change meaning. Tests cover selected examples and do not prove the target of 90% recall or zero unsupported confirmations.
2. **Estimation readiness** — The 20-finding browser scenario passed priority changes, linked decision counts, acceptance and reopening. The browser scenario uses a controlled analysis response.
3. **Reply revisions** — Earlier answers remain visible. The review preview supports automatic and manual links. Tests cover changed schedules, restored checklist eligibility after fresh review, and chains with cycles. A reviewer can override a proposed link.

The new rules flag several incompatible meanings such as anonymous submissions versus mandatory names or public versus restricted access. They rely on wording and explicit prerequisites. A paraphrase can be missed, an ambiguous reference can be linked incorrectly, and a change warning is not proof of a contradiction.

## Extraction evidence and latency

| Run | Evidence | Limit |
| --- | --- | --- |
| Historical frozen evaluation | 35 of 100 requests. 88 of 88 labelled explicit deliverables recovered. One omitted constraint, no duplicate matches or unsupported confirmed deliverables recorded. | Earlier extraction code. Full acceptance pending. |
| [Independent holdout snapshot](../fixtures/requests/holdout-results.partial.json) | Two of six requests completed. Six labelled checks matched. Durations were 1,431 ms and 1,390 ms. | Provider HTTP 429 with 864-second retry delay. Earlier code. Too few observations to establish typical latency. |
| Current implementation | Offline fixtures and browser regression tests only | No new accuracy, speedup or generalisation claim. |

The earlier runs are separate and must not be combined. [Progress notes](round-progress.md) document provenance. For a future approved run, report sample size, model and source fingerprint, errors, evidence, status and category agreement, omissions, duplicates, unsupported confirmations and successful p50/p95 separately.

## Reproduction

Use Node 24 and install the locked dependencies. Follow [cloud setup](cloud-release.md) for the environment. These commands exclude both 100-request suites. Keep live Groq test flags disabled.

```sh
npm run typecheck
npm run lint
npx vitest run tests/unit/brief.test.ts tests/unit/analysis.test.ts tests/unit/impact.test.ts tests/unit/account-recovery.test.ts tests/unit/analyse-route.test.ts tests/unit/cloud-auth.test.ts
npm run build
npm run test:e2e -- --workers=3
node --env-file=.env.local tests/cloud-access.mjs
```

## Release decisions

- Enable leaked-password protection if available and verify it in the Supabase dashboard. The security advisor flagged this setting. Review the authenticated write function after permission changes. Its privileged access is intentional for atomic saves. Deletion markers have no direct client policy.
- Allow the recovery callback, configure email delivery and exercise a real reset. Follow up with the separate authenticated history test. Never include credentials in reports.
- Test a clean hosted build with representative provider capacity. Run the [five-person pilot](../REVIEW-PILOT.md) and record unaided completion and time differences. No genuine participant results are available yet.
- Review the [architecture and database diagrams](architecture.md) when changing storage or session handling.
