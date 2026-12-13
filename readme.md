# BriefReady

A clearer brief, before work begins.

BriefReady turns a vague client request into evidence-linked requirements, focused clarification questions and an editable brief. Scope Forks expose alternative meanings before they become accidental commitments.

**Status:** Paste a request for Groq analysis or draft manually. Review evidence and client replies before copying a checklist. Session data clears on refresh.

## Screenshots

Choose **Clinic website** from the offline examples to follow this walkthrough without an API key.

### 1. Read the request

The clinic wants a contact form and appointment booking. What happens after a patient picks a time?

![The request screen with the clinic website example loaded](screenshots/request.png)

### 2. Compare booking options

The Scope Fork highlights the client's words and asks whether staff should confirm each request or patients should be able to reserve a slot immediately.

![Review screen showing the highlighted booking request and both options unselected](screenshots/review.png)

### 3. Preview the brief

The contact form is in scope. Booking and the launch date stay open for review.

![Editable clinic brief showing one of three decisions covered and two still open](screenshots/brief.png)

## Start here
- [Product plan](product.md): scope, acceptance criteria, architecture, demo and evaluation targets.
- [Agent guide](agent.md): implementation and evidence rules.
- [Build checklist](docs/build-checklist.md): initial execution order.

## Structure
```text
src/
  app/api/analyse/    # Planned server endpoint
  components/        # Source, findings, forks and export UI
  features/review/   # Session state and review actions
  lib/domain/        # Types, schemas, evidence and export logic
  lib/ai/            # Server-only provider adapter and prompts
  lib/server/        # Limits, timeout and rate-limit helpers
public/              # Static assets
fixtures/requests/   # Synthetic requests and expected labels
 tests/unit/         # Domain and validation tests
 tests/e2e/          # Browser workflows
 docs/               # Build checklist and evaluation evidence
```

## Development setup

Use Node.js 24 and run `npm ci`, then `npm run dev`. Open http://localhost:3000.
Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
After building, run `npm run test:e2e` with Google Chrome installed. Unit tests exercise labelled synthetic requests and invalid drafts.

Copy .env.example to .env.local when wiring inference. Set a server-only GROQ_API_KEY and verify the chosen GROQ_MODEL against provider availability. Never prefix secrets with NEXT_PUBLIC_. Do not commit .env.local.

## Clinic demo

1. Paste this synthetic request and select **Analyse**.

   > Build a clinic website with a contact form. Let patients book appointments. No online payments. We have not decided on a launch date.

2. Open the booking finding. Compare a staff-approved appointment request with an instantly confirmed reservation. Select a working interpretation and show that the checklist still excludes both possibilities.
3. Record the client's reply on the booking finding.

   > Show available times. Patients will call reception to book.

4. Use the reply as the revised deliverable, check it against the highlighted evidence, and confirm the checked item. Copy the checklist. It should contain only the client's revised wording. Copy the full brief to show the payment constraint and unresolved launch date alongside it.

## Team and provenance
The supplied BriefReady proposal names Binary Beans and lists Rwitabrato Hanpal and Anushka Ghosh. CodeEncoders is the workspace directory name. Evaluation targets and proposed team responsibilities are documented in the product plan.

To run the live synthetic smoke test, configure the server-only Groq key in
`.env.local`, build, then run `TEST_LIVE_GROQ=1 npm run test:e2e`.

For the live fixture evaluation, run
`TEST_LIVE_GROQ=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/live-evaluation.test.ts`.
It compares each validated draft with the fixture’s labelled status, category and evidence phrase. Explicit recall uses the 11 confirmed labels. The fixtures label one expected finding per request, so this score cannot establish the correctness of every additional model finding.

## Live extraction evaluation · 12 December 2026

Groq `openai/gpt-oss-20b` processed the same 30 synthetic requests in each run. The fixture labels and evaluator were unchanged.

| Run | Valid drafts | Label matches | Explicit recall | Unexpected checklist candidates | Median validated latency |
| --- | --- | --- | --- | --- | --- |
| Baseline | 27/30 | 12/30 | 8/11 | 2 across 22 checks, including one punctuation difference | 985 ms |
| Revised prompt and evidence handling | 30/30 | 25/30 | 11/11 | 3 across 25 checks | 1,375 ms |
| Final ambiguity and copy safeguards | 30/30 | 30/30 | 11/11 | 0 across 25 checks | 1,439 ms |

The baseline rejected three invalid evidence spans. The intermediate run still offered vague booking, delivery and integration requests as checklist candidates. The final run passed the automated gates, with a 454 ms increase in median latency over baseline. Timing includes retries for validated requests and excludes the pause between fixtures.

These are regression results on examples used during development. Each fixture checks one expected finding. Five missing-detail cases allow other deliverables and are excluded from checklist comparisons. Exact source matching checks provenance only. Generalization to unseen requests and the five-person pilot remain unverified.

The [Round 1 progress audit and proposed Round 3 improvements](docs/round-progress.md) include a local judging walkthrough, acceptance checks and the three commitments drafted for submission.

## Release check · 13 December 2026

The latest local production build passed lint, type checking, 103 offline unit tests and 22 browser tests including a live API check. The standard Groq evaluation completed 30/30 synthetic requests, up from 29/30 in the preceding run. It matched all 30 labels, recalled 11/11 explicit requirements and verified 31/31 source spans. Review found no unsupported claims among 16 confirmations. No fork alternatives leaked into confirmed exports. Median validated latency was 1,013.5 ms.

Use the [three-minute clinic demo](tests/e2e/demo.md) for a repeatable walkthrough. It uses prepared data. The evaluation above used live inference on development fixtures. Public deployment and physical phone checks remain unverified.
