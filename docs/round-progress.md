# BriefReady round progress

## Round 1 plan and current implementation

| Planned capability | What a judge can verify |
| --- | --- |
| Request intake and recovery | Paste up to 10,000 characters. A failed analysis retains the text for retry or manual drafting. |
| Evidence-based classification | Select a finding to inspect the original wording. Missing information has an open question. |
| Scope Forks | Compare two interpretations or leave the choice open. A private selection alone cannot confirm work. |
| Client clarification | Record a reply, review it, then accept it. Related decisions can reopen for review. |
| Export | Edit and copy the brief, review deliverables for the checklist, and copy prioritised questions. |

The project uses local React state for a single session. Refreshing clears the draft. Exact quotation checks verify source wording. A person still needs to check whether each interpretation follows from that wording.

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

## Proposed Round 3 commitments

1. **Extraction reliability.** Freeze 100 new requests across industries before testing. Score each expected finding for evidence, status and category. Target at least 90% recall and zero unsupported confirmed deliverables. Report omissions and duplicates separately.
2. **Estimation readiness.** Let reviewers change question priorities and see why each item blocks estimation. Test a 20-finding request with linked decisions. Accepting and reopening replies must update counts and question order consistently.
3. **Client clarification history.** Retain successive reply versions in the session and show affected decisions before applying changes. A contradictory reply must reopen affected work for review and remove it from export until resolved.

Run a five-person usability pilot with a target of four unaided completions. Record observed failures and task times alongside the results.
