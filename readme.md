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

## Round 3 accomplishments

A client asks for appointment booking. Does reception call back, or does the patient reserve a slot immediately? BriefReady keeps both possibilities open until the reviewer checks the client’s reply. If that reply changes, the reviewer can see which decisions need another look before sharing the brief.

| Round 2 commitment | What Round 3 delivered | Evidence |
| --- | --- | --- |
| Improve extraction reliability | Check quoted evidence against the request, separate deliverables from exclusions and flag missing details. | The [frozen benchmark](#round-3-extraction-results) met both targets of at least 90% explicit deliverable recall and zero unsupported confirmations. |
| Explain estimation readiness | Show what blocks an estimate, why it matters and which question to ask next. Reviewers can reorder questions within a priority group. | A [20-finding browser test](tests/e2e/revisions.spec.ts) checks priority changes, linked decisions and updated blocker counts. |
| Preserve client clarification history | Compare earlier and revised replies, preview affected decisions and reopen linked work. Affected checklist items need fresh review. | [Review tests](tests/e2e/review.spec.ts) cover conflicting replies, partial answers and checklist eligibility. |

**Try it without an API key.** Follow the [three-minute clinic walkthrough](tests/e2e/demo.md) after [starting the app locally](#run-locally). Open **Extraction results** in the footer to inspect the recorded benchmark by request, finding or outcome.

### Other improvements

- **Review and handoff.** Filter decision cards by status, jump to a quote in a long request and return to the question. In Brief, expand **Review open decisions** and choose a question to reopen it in Review. Export the brief through **Print / Save PDF** or **Download for Word (.docx)**. A sample clinic export opened in Microsoft Word and retained its text and heading structure when imported into Google Docs.
- **Safer editing.** The app warns before exporting a manually edited brief after the review changes. The editor keeps the manual text while preview and export use the latest review. Rebuilding asks for confirmation and offers **Restore previous edits** while the project remains open.
- **Recovery and accessibility.** Failed analysis keeps the original request available for retry or manual drafting. Save failures offer recovery actions. The interface supports dark mode, keyboard navigation and responsive layouts. [Browser checks](tests/e2e/navigation.spec.ts) cover keyboard-only use and simulated phone and tablet sizes.

## The rules of the brief

Like any good working document, BriefReady answers to what you need from it:

| you want | you do |
|---|---|
| every line traced back to the client's words | Paste the request and inspect the quoted evidence beside each finding |
| alternative meanings to stay open, not become commitments | Compare Scope Forks side by side. A tentative selection stays out of the brief. |
| a clarification the client actually gave | Paste their exact words, review them against the request, then accept |
| a handoff checklist without speculative work | Copy confirmed deliverables only; optional and disputed items stay out |
| confidence the analysis isn't inventing sources | Quoted evidence is checked against the original text. Missing details can have no matching quote. |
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

To revisit a question, expand **Review 2 open decisions** in the brief and choose **Launch date**. Review opens with that decision focused. Choose **Got it** on the review tip to hide it for the rest of the session.

### Mobile walkthrough

These 375 px Chrome captures use a fixed clinic response. The reviewer considers a revision, then cancels it. The brief keeps the accepted reply that reception will call.

| Stage | What to check |
| --- | --- |
| [Scope Fork](tests/e2e/demo/02-comparison-mobile.png) | Choosing “Reserve a slot” shows the impact of that interpretation. The choice stays tentative. |
| [Review the reply](tests/e2e/demo/03-review-mobile.png) | Compare the client's words with the tentative choice before accepting the reply. |
| [Revised wording](tests/e2e/demo/04-revision-mobile.png) | Check what changed before updating the brief. |
| [Project brief](tests/e2e/demo/05-brief-mobile.png) | Check the accepted wording and remaining questions before export. |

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

The app can process some structured requests locally. Other live requests send the pasted text to Groq. Remove sensitive details first. Check provider data settings before using real client material.

## How it works

| Stage | Implementation | Responsibility |
|---|---|---|
| Request | [Workspace.tsx](src/features/review/Workspace.tsx) | React manages the draft, offline examples and session navigation. |
| API | [POST /api/analyse](src/app/api/analyse/route.ts) | The Next.js route validates input, checks local rules before reserving provider capacity and returns errors the UI can act on. |
| Extraction | [Groq adapter](src/lib/ai/groq.ts) | Requests structured findings and retries recoverable generation failures within a shared timeout. |
| Evidence | [Domain validation](src/lib/domain/brief.ts) | Zod checks the draft structure, question links and quotation offsets against the source. |
| Review | [Assembly.tsx](src/features/review/Assembly.tsx) | Users compare interpretations, edit questions and verify client replies against the original request. |
| Export | [Project logic](src/features/review/project.ts) | Builds the editable brief, prioritised questions and selected deliverables checklist. |

## Try the review workflow

- **Separate a feature from its implementation.** In the clinic example, choose instant reservation. Open the brief and verify that the tentative choice has not become a commitment.
- **Review a clarification.** Enter "Collect preferred times. Reception will call to confirm." Review the evidence, resolve any flagged conflict and accept the reply. Check that the launch date stays open.
- **Prepare a handoff.** Preview the brief, select confirmed work and use **Copy everything**. The checklist preview uses boxes and the copied text uses Markdown. Budget and timing questions retain their original wording where available.

## What you can trust

**Confirmed** means the request explicitly supports the finding. A source match shows where the words came from. The reviewer still needs to check their meaning. Missing requirements remain open questions. Only selected, eligible deliverables enter the checklist.

## Limitations

- Guest recovery is off by default. Select **Keep draft after refresh in this tab** on Request, then **Restore guest draft** after a reload. Clearing the checkbox removes the stored copy.
- Input is limited to 10,000 characters. Provider availability, quota and response quality vary. After a failed analysis, retry or draft manually from the retained request.
- Exact quotations establish where wording came from. They cannot prove that the interpretation is right. Review missing decisions, conflicts and checklist suggestions before sharing.
- Live analysis allows 4 jobs per browser session and 12 total per rolling minute. Each job can use two provider calls. [Configure Supabase shared limits](docs/cloud-release.md#shared-analysis-limits) for multiple instances. Standalone mode without a limit secret enforces both caps per process. Local rules and cache hits consume no slots.
- A worker can hold up to 64 successful analysis results, including evidence quotes, in memory for 30 seconds. Reuse requires the same session cookie, model and exact request. Avoid pasting secrets.

## Verification

The [Round 3 release checks](docs/technical-evaluation.md) recorded 219 passing unit tests. The local production build passed. Chrome passed 61 checks with screenshot capture and the virtual screen reader enabled. The opt-in live Groq test was skipped.

The [navigation checks](tests/e2e/navigation.spec.ts) cover keyboard operation, an emulated phone keyboard viewport, touch navigation from Brief to Review and a virtual screen reader. At 320, 375 and 430 px they check that the next action fits, filters are visible without horizontal scrolling and filter changes update the screen-reader announcement. Physical phones, native screen readers and unfamiliar-user sessions remain unverified.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Install Google Chrome for Playwright and leave port 3100 free. The browser suite starts the production build. To serve it yourself after building, run `npm start`.

To refresh the README and walkthrough images after a build, run this in PowerShell. The test captures the offline clinic example for the README and uses a fixed analysis response for the desktop and mobile walkthrough.

```powershell
$env:CAPTURE_DEMO = "1"
try { npm run test:e2e -- demo.spec.ts } finally { Remove-Item Env:CAPTURE_DEMO }
```

Optional live tests send synthetic text to Groq and consume quota. In PowerShell, after configuring the key and building, run

```powershell
$env:TEST_LIVE_GROQ = "1"
npm run test:e2e -- --grep "live Groq"
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/live-evaluation.test.ts
Remove-Item Env:TEST_LIVE_GROQ
```

## Round 3 extraction results

The [recorded evaluation](fixtures/requests/evaluation-results.json) completed all [100 frozen synthetic requests](fixtures/requests/round3.jsonl) using the local parser, with **zero Groq calls**. The templates were known during development. These results measure performance on that wording.

| Measure | Result |
| --- | --- |
| Explicit deliverables recovered | 250/250 (100%) |
| Unsupported confirmed deliverables | 0 |
| Duplicate matches | 0 |
| Evidence, status and category | 310/320 matches for each measure |
| Omitted labels | 10 instances of “Keep it modern” |
| Failed requests | 0 |

The separate six-request wording test matched **15/18 checks**, including **10/12 deliverable checks**, before fixes. Five requests used Groq. After fixes, two requests completed with 6/6 checks matched before a rate limit stopped the rerun. A complete post-fix result and a Groq-only score remain unavailable.

See the [technical evaluation](docs/technical-evaluation.md) for scoring, omissions, test coverage and limitations. The [progress log](docs/round-progress.md) preserves earlier runs and the original targets. To run the frozen benchmark again, configure the server key first. This command may consume provider quota.

```powershell
$env:TEST_ROUND3 = "1"
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/round3.test.ts
Remove-Item Env:TEST_ROUND3
```

## Five-Scenario Usability Simulation

The [five synthetic scenarios](tests/e2e/pilot-synthetic.md) test how the calculator handles unaided, assisted and incomplete tasks against the [pilot targets](REVIEW-PILOT.md).

| Measure | Simulated result | Target |
| --- | --- | --- |
| Unaided completion | 3 of 5 | 4 of 5 |
| Median time reduction | 36% | At least 30% |

Four scenarios finished, including one with assistance. Across those four pairs, the simulated median was 6 min 15 sec manually and 4 min in BriefReady. The incomplete scenario counts against unaided completion and is excluded from both timing medians.

Run `node tests/e2e/score-pilot.mjs tests/e2e/pilot-synthetic.md` to reproduce the simulation.

## My Projects and accounts

Guests can try the prepared examples without signing in. Choose **Sign in → Create account** to keep projects across sessions. Live submissions save the original request before analysis. Active live projects autosave, and examples require **Save current version**.

Open **My Projects** to start a **New Project**, search by project name, request, draft, question or reply, sort by readiness or last update, resume, rename, duplicate, archive or delete a project. Choose **History** to compare a saved version with the current brief. Wait for **Version saved** before leaving. Account settings and sign-out are in the profile menu.

For cloud accounts see the [Supabase setup](docs/cloud-release.md). See [technical results](docs/round-progress.md) for test coverage and limitations.

With cloud mode disabled, the Node server uses SQLite at `.briefready/history.sqlite`. Use a persistent writable disk for accounts and history. Passwords use salted scrypt hashes. Request text is stored as plaintext in the database. The browser test server uses an in-memory database.

## Remaining validation

1. Use the [pilot session sheet](tests/e2e/pilot.md) to measure unaided completion, time and points of confusion with five unfamiliar users. Retest changes with a fresh group.
2. Check touch, the on-screen keyboard and native screen readers on physical iOS and Android devices.
3. Complete the independent rerun when quota allows, then evaluate fresh requests that were never used for fixes.
4. Verify cloud email delivery, password reset and cross-session access with a controlled mailbox before public release.

## Technical documentation

- [System architecture and database diagrams](docs/architecture.md)
- [Technical evaluation and release gaps](docs/technical-evaluation.md)
- [Cloud access and password recovery](docs/cloud-release.md)

## Team

Binary Beans · Rwitabrato Hanpal and Anushka Ghosh
