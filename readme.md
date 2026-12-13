# BriefReady

A clearer brief, before work begins.

BriefReady turns a vague client request into evidence-linked requirements, focused clarification questions and an editable brief. Scope Forks expose alternative meanings before they become accidental commitments.

**Status:** Paste a request for Groq analysis or draft manually. Review evidence and client replies before copying a checklist. Session data clears on refresh.

## Run locally

Use Node.js 22.13 or newer and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [BriefReady](http://localhost:3000). For a key-free walkthrough, select **Clinic website** under **Try an example**, then **Find the missing pieces**. Keep the sample unchanged to use the prepared response.

### Live analysis

1. Copy `.env.example` to `.env.local` if you do not already have one.
2. Set `GROQ_API_KEY` on the server. The default `GROQ_MODEL` is `openai/gpt-oss-20b`. Keep the key out of source control and never use a `NEXT_PUBLIC_` prefix.
3. Restart the development server. Paste your own request on **Request**. If an offline example is active, select **Use live analysis** first.

Live requests send the pasted text to Groq. Remove sensitive details first. Check provider data settings before using real client material.

## How it works

| Stage | Implementation | Responsibility |
| --- | --- | --- |
| Request | [Workspace.tsx](src/features/review/Workspace.tsx) | React manages the draft, offline examples and session navigation. |
| API | [POST /api/analyse](src/app/api/analyse/route.ts) | The Next.js route validates input, applies per-instance limits and returns errors the UI can act on. |
| Extraction | [Groq adapter](src/lib/ai/groq.ts) | Requests structured findings and retries recoverable generation failures within a shared timeout. |
| Evidence | [Domain validation](src/lib/domain/brief.ts) | Zod checks the draft structure, question links and quotation offsets against the source. |
| Review | [Assembly.tsx](src/features/review/Assembly.tsx) | Users compare interpretations, edit questions and verify client replies against the original request. |
| Export | [Project logic](src/features/review/project.ts) | Builds the editable brief, prioritised questions and selected deliverables checklist. |

## Improvements to try

- **Separate a feature from its implementation.** In the clinic example, choose instant reservation. Open the brief and verify that the tentative choice has not become a commitment.
- **Review a clarification.** Enter “Collect preferred times. Reception will call to confirm.” Review the evidence, resolve any flagged conflict and accept the reply. Check that the launch date stays open.
- **Prepare a handoff.** Preview the brief, select confirmed work and use **Copy everything**. The checklist preview uses boxes and the copied text uses Markdown. Budget and timing questions retain their original wording where available.

## Limitations

- One browser session holds the project. Copy your work before refreshing. Rebuilding an edited brief can replace manual changes.
- Input is limited to 10,000 characters. Provider availability, quota and response quality vary. After a failed analysis, retry or draft manually from the retained request.
- Exact quotations establish where wording came from. They cannot prove that the interpretation is right. Review missing decisions, conflicts and checklist suggestions before sharing.
- Rate limits apply per server instance. A scaled deployment needs shared enforcement.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Install Google Chrome for Playwright and leave port 3100 free. The browser suite starts the production build. To serve it yourself after building, run `npm start`.

Optional live tests send synthetic text to Groq and consume quota. In PowerShell, after configuring the key and building, run

```powershell
$env:TEST_LIVE_GROQ = "1"
npm run test:e2e -- --grep "live Groq"
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/live-evaluation.test.ts
Remove-Item Env:TEST_LIVE_GROQ
```

## Five-person usability pilot

**Pending recruitment.** No participant data has been recorded. Follow the [protocol](REVIEW-PILOT.md) and [session sheet](tests/e2e/pilot.md). The targets are four unaided completions out of five and a 30% reduction in median time versus manual drafting. The synthetic evaluations below measure extraction quality and latency separately.

The [five-case synthetic example](tests/e2e/pilot-synthetic.md) demonstrates how the calculator handles assistance and incomplete tasks. All inputs are invented for testing. Run `node tests/e2e/score-pilot.mjs tests/e2e/pilot-synthetic.md` to reproduce the example.

## Team

Binary Beans · Rwitabrato Hanpal and Anushka Ghosh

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

The local production build tested on 13 December passed lint, type checking, 103 offline unit tests and 22 browser tests including a live API check. The standard Groq evaluation completed 30/30 synthetic requests, up from 29/30 in the preceding run. It matched all 30 labels, recalled 11/11 explicit requirements and verified 31/31 source spans. Review found no unsupported claims among 16 confirmations. No fork alternatives leaked into confirmed exports. Median validated latency was 1,013.5 ms.

Use the [three-minute clinic demo](tests/e2e/demo.md) for a repeatable walkthrough. It uses prepared data. The evaluation above used live inference on development fixtures. Public deployment and physical phone checks remain unverified.
