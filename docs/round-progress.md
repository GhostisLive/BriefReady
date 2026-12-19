# BriefReady round progress

## Historical evaluation

The full frozen set completed on version 9b5c2c4f69fcab99 using local extraction for all 100 requests. All 250 explicit deliverables were recovered. Ten preference spans differed. The separate six-request evaluation matched 15 of 18 checks before fixes. See the [technical evaluation](technical-evaluation.md) for omission analysis, limitations and the partial post-fix run.

## Historical checkpoints

## Extraction and reply safety update

The latest targeted suite passed 194 tests across five files. The account checks cover cross-origin submissions, writes for another owner and replay of signed-out sessions in the local database. Cloud authentication still requires separate validation.

A small allowlist of plain feature lists can be processed without a provider call. Matching concurrent submissions now consume one inference slot. Other requests still use model extraction and evidence checks. The new exclusion, duplicate, date, budget and reply-change rules are conservative text patterns and can miss paraphrases. Automatic links are visible and removable before applying the reply. Reviewers should check timing, scope and linked work before accepting changes.

The [partial six-request holdout](../fixtures/requests/holdout-results.partial.json) recorded 6 matched checks from the first 2 requests. Groq returned 429 before the third completed. The two observed durations were 1,390 and 1,431 ms. The extraction code changed after this snapshot to handle background information. No overall accuracy or speedup can be inferred. The separate 100-request evaluation was paused at this checkpoint.

## Backend verification · 18 December 2026

| Check | Result |
| --- | --- |
| Offline unit tests | 182 passed, three live tests skipped |
| Browser tests | 31 passed in 17.1 seconds, one skipped |
| Static checks | TypeScript, lint and production build passed |
| Guest recovery | Manual drafting worked during a simulated 429 with no account writes |
| Live synthetic smoke request | HTTP 429 in 1,586.9 ms with a retry delay of 864 seconds |
| Supabase | Two-owner SQL isolation, idempotent saves and stale-save rejection passed. Authenticated app test requires a confirmed test account. |

The smoke test measures a rate-limit response. Successful live extraction latency and accuracy for this build remain unmeasured. The API reports Server-Timing per request and logs rolling p50 and p95 for the latest 100 calls per response status per instance. At this earlier checkpoint concurrent identical requests shared one inference and consumed individual submission slots. The provider cooldown uses Retry-After seconds or a date and defaults to 30 seconds.

The new conflict and workflow tests use simulated provider responses. Rules cover matching fee, prerequisite and mandatory versus prohibited clauses, plus selected staff versus automatic workflows. Suggested decision links use shared terms and a short synonym list. Review remains necessary. A service failure during the second pass leaves first-pass confirmations unresolved.

Reproduce with `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:e2e`. This run excluded the 100-request benchmark. Earlier scores below belong to the earlier extraction version.

## Round 3 backend checkpoint · 18 December 2026

Groq rate-limited request 36. The first 35 validated drafts recovered 88 of 88 explicit deliverables. Evidence, status and category each matched 112 of 113 labels. The scorer found zero unsupported confirmed deliverables, zero duplicate matches and zero validation failures in these drafts. Request 35 omitted the constraint “Exclude registration.” The remaining 65 requests are unscored. Both acceptance thresholds require the complete run.

The benchmark normalizes CRLF before verifying the frozen fixture hash. It stores synthetic results under the ignored `.briefready/benchmarks/` directory by fixture, model and extraction source fingerprint. Run these commands from the same checkout with the project Node runtime.

- Inspect saved results with `ROUND3_CACHED_ONLY=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/round3.test.ts`. An incomplete run reports its scores and exits with a failure.
- Resume when quota is available with `RESUME_ROUND3=1 TEST_ROUND3=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/round3.test.ts`. A changed model or extraction source starts a fresh run.

The 20-finding browser scenario passed. It checks question order, blocker counts, linked revisions and explicit checklist reselection after conflict resolution.

## Round 1 plan and current implementation

| Planned capability | What a judge can verify |
| --- | --- |
| Request intake and recovery | Paste up to 10,000 characters. A failed analysis retains the text for retry or manual drafting. |
| Evidence-based classification | Select a finding to inspect the original wording. Missing information has an open question. |
| Scope Forks | Compare two interpretations or leave the choice open. A private selection alone cannot confirm work. |
| Client clarification | Record a reply, review it, then accept it. Related decisions can reopen for review. |
| Export | Edit and copy the brief, review deliverables for the checklist, and copy prioritised questions. |

Guests lose drafts on refresh. Signed-in users can resume saved project versions. Exact quotation checks verify source wording. A person still needs to check whether each interpretation follows from that wording.

## Judging walkthrough

Open [BriefReady](https://briefready-olive-tau.vercel.app) and paste this synthetic request.

> We need a website for our pottery studio. Show the workshop calendar. Let visitors book classes. We might sell gift cards later. Our budget is around INR 40000. We prefer to launch in April.

1. Run live analysis and inspect the calendar and class booking evidence separately.
2. Check whether booking needs staff approval. Compare the options, then record the sample reply “Staff must approve each registration.” Review and accept it.
3. Open the brief and verify that April and the budget remain tentative. Check that optional gift cards and instant confirmation stay out of the deliverables checklist.
4. Edit a line, copy the brief and verify that the pasted version includes the edit.

These are acceptance checks for the current source. The public build may lag local changes.

## Cross-domain evaluation checkpoint

The first two-pass version completed 52 of 100 synthetic requests before Groq reached its daily token limit. It matched 66 of 105 expected findings (62.9%). Eight requests failed validation and count as misses. The fixture contains five repeating patterns across 20 domains, so this measures coverage of those patterns. It does not measure precision or establish overall accuracy.

| Expected finding | Matched |
| --- | --- |
| Separate actions | 16/22 |
| Fixed date | 10/11 |
| Dependency | 10/11 |
| Exclusion | 11/11 |
| Conflict | 1/10 |
| Workflow comparison | 0/10 |
| Approximate budget | 4/10 |
| Optional work | 7/10 |
| Preferred date | 7/10 |

The reviewer now requests separate evidence for incompatible clauses and separate workflow choices. These changes came after the checkpoint. Re-evaluate with the same labels and report the revised run separately. Keep a fresh holdout for any claim about unfamiliar wording.

Run from PowerShell with Groq credentials in the local environment. The runner resumes saved rows only for matching source, fixture, test and model fingerprints. Results stay in the ignored test-results directory. A passing run means the evaluation completed. Check the missed count to assess coverage.

```powershell
$env:TEST_GENERALISATION='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/generalisation.test.ts --reporter=verbose
```

## Original Round 3 commitments

1. **Extraction reliability.** Freeze 100 new requests across industries before testing. Score each expected finding for evidence, status and category. Target at least 90% recall and zero unsupported confirmed deliverables. Report omissions and duplicates separately.
2. **Estimation readiness.** Let reviewers change question priorities and see why each item blocks estimation. Test a 20-finding request with linked decisions. Accepting and reopening replies must update counts and question order consistently.
3. **Client clarification history.** Retain successive reply versions in the session and show affected decisions before applying changes. A contradictory reply must reopen affected work for review and remove it from export until resolved.

Run a five-person usability pilot with a target of four unaided completions. Record observed failures and task times alongside the results.
