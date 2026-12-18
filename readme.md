# 📝 BriefReady

A clearer client brief, before work begins.

<p align="center">
  <a href="https://nextjs.org"><img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16" /></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white" alt="React 19" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="Strict TypeScript" />
  <img src="https://img.shields.io/badge/Node-%3E%3D22.13-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js >=22.13" />
  <img src="https://img.shields.io/badge/tests-vitest%20%7C%20playwright-7e22ce?style=flat-square" alt="vitest and Playwright" />
  <a href="../../pulls"><img src="https://img.shields.io/badge/PRs-welcome-2ea44f?style=flat-square" alt="PRs welcome" /></a>
</p>

<p align="center">
  <img src="screenshots/request.png" width="720" alt="The request screen with the clinic website example loaded" />
</p>

BriefReady turns a vague client request into evidence-linked requirements, focused clarification questions and an editable brief. Scope Forks expose alternative meanings before they become accidental commitments.

**Status:** Paste a request for Groq analysis or draft manually. Review evidence and client replies before copying a checklist. Guests can work immediately. Sign in to keep live project revisions after refresh.

## Why evidence first

A client request is a contract in the making. When "book appointments" quietly becomes "instant confirmation," work starts on the wrong thing. BriefReady treats every requirement as a quotation tied to an exact span of the client's own words, every ambiguity as an open question, and every alternative meaning as a fork the client must choose. You don't write the brief from memory — you verify it against what the client actually said.

## The rules of the brief

Like any good working document, BriefReady answers to what you need from it:

| you want | you do |
|---|---|
| every line traced back to the client's words | Paste the request and inspect the quoted evidence beside each finding |
| alternative meanings to stay open, not become commitments | Compare Scope Forks side by side; select only what the client confirms |
| a clarification the client actually gave | Paste their exact words, review them against the request, then accept |
| a handoff checklist without speculative work | Copy confirmed deliverables only; optional and disputed items stay out |
| confidence the analysis isn't inventing sources | Every finding carries exact quotation offsets verified against the source |
| to walk through it without an API key | Select **Clinic website** under **Try an example** for a prepared demo |

## Gallery

Same request, three moments in the review:

<p align="center">
  <img src="screenshots/request.png" width="720" alt="1 · Read the request — the clinic website example" />
</p>

**1. Read the request.** The clinic wants a contact form and appointment booking. What happens after a patient picks a time?

<p align="center">
  <img src="screenshots/review.png" width="720" alt="2 · Compare booking options — Scope Fork with both options unselected" />
</p>

**2. Compare booking options.** The Scope Fork highlights the client's words and asks whether staff confirm each request or patients reserve a slot immediately.

<p align="center">
  <img src="screenshots/brief.png" width="720" alt="3 · Preview the brief — one decision covered, two still open" />
</p>

**3. Preview the brief.** The contact form is in scope. Booking and the launch date stay open for review.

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
|---|---|---|
| Request | [Workspace.tsx](src/features/review/Workspace.tsx) | React manages the draft, offline examples and session navigation. |
| API | [POST /api/analyse](src/app/api/analyse/route.ts) | The Next.js route validates input, applies per-instance limits and returns errors the UI can act on. |
| Extraction | [Groq adapter](src/lib/ai/groq.ts) | Requests structured findings and retries recoverable generation failures within a shared timeout. |
| Evidence | [Domain validation](src/lib/domain/brief.ts) | Zod checks the draft structure, question links and quotation offsets against the source. |
| Review | [Assembly.tsx](src/features/review/Assembly.tsx) | Users compare interpretations, edit questions and verify client replies against the original request. |
| Export | [Project logic](src/features/review/project.ts) | Builds the editable brief, prioritised questions and selected deliverables checklist. |

## Improvements to try

- **Separate a feature from its implementation.** In the clinic example, choose instant reservation. Open the brief and verify that the tentative choice has not become a commitment.
- **Review a clarification.** Enter "Collect preferred times. Reception will call to confirm." Review the evidence, resolve any flagged conflict and accept the reply. Check that the launch date stays open.
- **Prepare a handoff.** Preview the brief, select confirmed work and use **Copy everything**. The checklist preview uses boxes and the copied text uses Markdown. Budget and timing questions retain their original wording where available.

## What you can trust

Every finding in the brief points at an exact span of the client's text, and the offsets are re-checked against the source before anything is shown. An analysis that cannot ground a finding is rejected rather than guessed at. Fork alternatives never leak into confirmed exports. Nothing in the brief becomes a commitment until you — or the client — review and accept it.

## Limitations

- Guest recovery is off by default. Select **Keep draft after refresh in this tab** on Request, then **Restore guest draft** after a reload. Clearing the checkbox removes the stored copy. Rebuilding an edited brief can replace manual changes.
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

## Five-person usability pilot

**Pending recruitment.** No participant data has been recorded. Follow the [protocol](REVIEW-PILOT.md) and [session sheet](tests/e2e/pilot.md). The targets are four unaided completions out of five and a 30% reduction in median time versus manual drafting. The synthetic evaluations below measure extraction quality and latency separately.

The [five-case synthetic example](tests/e2e/pilot-synthetic.md) demonstrates how the calculator handles assistance and incomplete tasks. All inputs are invented for testing. Run `node tests/e2e/score-pilot.mjs tests/e2e/pilot-synthetic.md` to reproduce the example.

## Round 3 review and evaluation

Review shows estimation blockers and the reason each affects pricing. Set priority within the conflict, blocker or preference group under Edit client questions. Accepting or reopening a reply recalculates the queue. Add revised reply previews linked work before submission. Shared question IDs link automatically. Suggested links are based on related terms. Review them before linking other decisions. Guest revisions last until refresh.

On 17 December 2026 the live Groq run on the frozen 100 synthetic requests across ten industries validated 99 drafts. The requests use ten repeated templates. The scorer verifies source offsets and compares labels after normalizing case, terminal punctuation, leading action verbs and articles.

| Measure | Observed |
| --- | --- |
| Explicit deliverable recall | 244/250 (97.6%) |
| Evidence matches | 309/320 |
| Status matches | 309/320 |
| Category matches | 305/320 |
| Omitted labels | 11, including three from failed request 73 |
| Duplicate label matches | 0 |
| Unsupported confirmed deliverables | 1 |

The safety gate failed. Request 68 combined two actions with a tracking exclusion. The remaining omissions came from requests 15, 25, 44, 54, 65, 73 and 79. The run used the first revised prompt. Subsequent changes shortened the prompt and tightened action splitting. A local regression test now separates the exclusion. A fresh live score for those changes is pending.

Run the live evaluation with `TEST_ROUND3=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/round3.test.ts`. This sends the frozen synthetic set to Groq. The local 20-finding browser scenario runs with `npm run test:e2e -- revisions` after building.

## Accounts and request history

Choose Sign in → Create account. Signed-in users can save a request manually. Live submissions save the original text before analysis, including when analysis fails. Request history lets users reopen and delete their own entries. Live reviews and edited briefs autosave as project versions. Wait for the save confirmation before leaving. Sign out clears the workspace.

For cloud accounts see the [Supabase setup](docs/cloud-release.md). See [technical results](docs/round-progress.md) for test coverage and limitations.

With cloud mode disabled, the Node server uses SQLite at `.briefready/history.sqlite`. Use a persistent writable disk for accounts and history. Passwords use salted scrypt hashes. Request text is stored as plaintext in the database. The browser test server uses an in-memory database.

## Technical documentation

- [System architecture and database diagrams](docs/architecture.md)
- [Technical evaluation and release gaps](docs/technical-evaluation.md)
- [Cloud access and password recovery](docs/cloud-release.md)

## Team

Binary Beans · Rwitabrato Hanpal and Anushka Ghosh
