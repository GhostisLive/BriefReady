<p align="center">
  <img src="public/pieces.png" width="290" alt="" />
</p>

<a id="briefready"></a>
<h1 align="center">BriefReady</h1>

<p align="center">
  <strong>Know what to build, what to ask, and what could change the estimate.</strong>
</p>

<p align="center">
  <a href="https://briefready-olive-tau.vercel.app"><img src="https://img.shields.io/badge/Open_BriefReady-254C3C?style=for-the-badge&logo=vercel&logoColor=white" alt="Open BriefReady" /></a>
  <a href="#clinic-walkthrough"><img src="https://img.shields.io/badge/Try_the_example-F6D66C?style=for-the-badge&labelColor=F6D66C" alt="Try the example" /></a>
  <a href="#run-locally"><img src="https://img.shields.io/badge/Run_locally-B94527?style=for-the-badge" alt="Run locally" /></a>
</p>

<p align="center">
  <a href="#review-guide">Review guide</a> ·
  <a href="#project-history">Project history</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#evaluation">Evaluation</a> ·
  <a href="docs/roadmap.md">Roadmap</a>
</p>

---

**BriefReady** helps freelancers and small agencies turn a client message into an editable project brief. It keeps the original wording beside each decision, puts questions that affect price and delivery first, and tracks what changes when the client revises an answer.

Imagine a client asks for *online booking*. A request form and a live reservation calendar both fit those words. They require different work. BriefReady helps you ask the question that separates them before you quote a price.

| 01 · Request | 02 · Review | 03 · Brief |
| :--- | :--- | :--- |
| Paste a message or load an example. | Check the evidence, compare choices and record answers. | Share the scope, send questions or export a reviewed checklist. |

![The Request screen with the offline clinic example loaded](screenshots/request.png)

> [!TIP]
> **First visit?** Open [BriefReady](https://briefready-olive-tau.vercel.app) and choose **Try the clinic example offline**. No account or API key is needed. The screenshots below show the local build, which may include features ahead of the hosted release.

## Clinic walkthrough

> Build a clinic website with a contact form. Let patients book appointments.

### 1 · Find the missing decision

Choose **Find the missing pieces**, then open **Appointment booking**. Review keeps the full original request visible and highlights the relevant wording in yellow. For longer messages, use **Jump to quote** to find the evidence in context. The clinic's request also leaves out the launch date.

A **Scope Fork** compares two interpretations of the same requirement.

| Choice | What patients experience | What the team needs to build |
| --- | --- | --- |
| Request a time | A receptionist calls back to confirm. | A way to collect preferences and route requests to staff. |
| Reserve a slot | The patient gets an immediate confirmation. | A live availability check and a way to prevent double bookings. |

Choose **Reserve a slot** to explore it. The choice stays tentative.

![Review showing the clinic request, the appointment options and the missing launch date](screenshots/review.png)

### 2 · Check the client's reply

Paste this answer into **Client answer** and select **Review client answer**.

> Collect preferred times. Reception will call to confirm.

The reply conflicts with the instant reservation you explored. Check the wording, acknowledge the difference and select **Accept reviewed reply**. If the client changes their mind, **Add revised reply** lets you compare the wording and preview which decisions may reopen.

### 3 · See what changed

Select **Open project brief**, then **Preview**. The brief now says reception will call to confirm. The launch date still blocks the estimate.

![The brief preview with the accepted callback workflow and the launch date still open](screenshots/brief.png)

<details>
<summary><strong>📱 Follow the same decision on a phone</strong></summary>

These captures use a fixed clinic response. Select an image to inspect the full screen. In the final step, the reviewer cancels the proposed revision, so the original callback answer remains in the brief.

| Compare options | Check the answer | Preview a revision | Read the brief |
| :---: | :---: | :---: | :---: |
| <a href="tests/e2e/demo/02-comparison-mobile.png"><img src="tests/e2e/demo/02-comparison-mobile.png" width="175" alt="Booking choices" /></a> | <a href="tests/e2e/demo/03-review-mobile.png"><img src="tests/e2e/demo/03-review-mobile.png" width="175" alt="Reply review" /></a> | <a href="tests/e2e/demo/04-revision-mobile.png"><img src="tests/e2e/demo/04-revision-mobile.png" width="175" alt="Changed wording" /></a> | <a href="tests/e2e/demo/05-brief-mobile.png"><img src="tests/e2e/demo/05-brief-mobile.png" width="175" alt="Brief preview" /></a> |

[Full keyboard walkthrough](tests/e2e/demo.md)

</details>

## Review guide

### Read the evidence

| Status | What it means | What to do |
| --- | --- | --- |
| 🟢 **Confirmed** | The source explicitly supports the finding. It may describe a deliverable, a constraint or an exclusion. | Read the quote before selecting any work for the checklist. |
| 🟠 **Unclear** | The wording allows several interpretations or includes a qualifier. | Ask a focused question. Keep optional and future work separate from the current estimate. |
| ⚪ **Missing** | The request leaves out a detail needed for planning. | Ask for the detail directly. There is no source quote for an omission. |
| 🔴 **Conflict** | Two instructions or replies may be incompatible. | Compare both statements and resolve the difference before relying on the decision. |

A quote tells you where an interpretation came from. It cannot guarantee the interpretation is right. Use **Why this classification** to inspect a finding, **Edit explanation** to add your interpretation, or **Add requirement** to record something the analysis missed. Added work stays open for client review.

### Decide what to ask first

Open **What blocks the estimate?** to see which questions affect the quote. Under **Edit client questions**, rewrite the wording and use **Ask first in group** or **Ask last in group** to adjust the order.

| Priority | Example | Why it matters |
| --- | --- | --- |
| Estimation blocker | Does checkout require payment at launch? | The answer can change cost, integrations and delivery time. |
| Development decision | Which address receives order alerts? | The team needs the answer before completing the workflow. |
| Preference | Which example best captures “modern”? | A reference helps the team agree on a visual direction. |

**Ready to estimate** means no tracked estimation blockers remain. Other questions can still be open. BriefReady does not calculate a price or approve a contract.

### Handle a change of mind

Suppose the clinic switches from callbacks to instant reservations after the first review.

1. Open the accepted decision and choose **Add revised reply**. Paste the new wording.
2. Compare the replies. Check suggested links to related work, such as confirmation messages. Add or remove links before submitting.
3. Review the new reply. Affected decisions can reopen and lose their checklist approval. The blocker count and question order update with the review.
4. Check **Requirement history** for earlier wording. In Brief, open **Scope changes** to compare revisions before sharing.

Use **Compact view** for long lists and **Jump to decision** on mobile. **Undo review edit** steps back through up to 20 review changes in the current workspace.

## Client handoff

| Deliverable | How to prepare it |
| --- | --- |
| **Project brief** | Edit the draft, check **Preview**, then copy it, print it, save a PDF or download a Word document. |
| **Clarification email** | Open **Preview clarification email** and copy the outstanding questions to your email client. |
| **Client questionnaire** | Download the Word questionnaire from the email preview. Each question has space for a reply. |
| **Reviewed checklist** | Select eligible deliverables individually. Reopened work needs fresh review before it can return. |
| **Combined handoff** | Use **Copy everything** for the brief, reviewed deliverables and open questions together. |

> [!IMPORTANT]
> If a decision changes after you edit the brief manually, compare the latest review with your edits before rebuilding. **Rebuild from review** replaces the edited text. **Restore previous edits** is available while that project remains open. Check the original request and any private details before sending a document.

## Project history

**Guests** can enable **Keep draft after refresh in this tab** and choose **Restore guest draft** after reloading. Closing the tab can lose the draft. Disable recovery on a shared device.

**Signed-in reviewers** can return to work through **My Projects**. Live submissions save the original request before analysis. Active live projects autosave. Use **Save current version** for prepared examples.

- **Resume** opens a saved version. Opening it alone does not create another history entry.
- **Compare with current** lets you inspect a saved brief alongside your active work.
- **Duplicate this version** starts a separate project from a historical snapshot. Use it to price an alternative without changing the original.
- **Manage project** contains rename, duplicate, archive and delete actions. Archive work you may need again. Wait for **Version saved** before leaving.

## Run locally

You need **Node.js 22.13 or newer** and npm. Start from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Select **Clinic website** under **Try an example** and keep the example unchanged to use the prepared findings.

| Goal | Configuration |
| --- | --- |
| Explore the workflow | No keys needed. Use a prepared example. |
| Analyse your own messages | Configure Groq for requests that the local rules cannot handle. |
| Keep local project history | Use the default SQLite mode on a machine with persistent storage. |
| Run on Vercel | Configure Supabase Auth, Postgres, the shared quota function and Groq before building. |

### Live analysis

1. Copy `.env.example` to `.env.local` if you do not already have one.
2. Set `GROQ_API_KEY` on the server. The default `GROQ_MODEL` is `openai/gpt-oss-20b`. Keep the key out of source control and never use a `NEXT_PUBLIC_` prefix.
3. Restart the development server. Paste your own request on **Request**. If an offline example is active, select **Use live analysis** first.

The app can process some structured requests locally. Other live requests send the pasted text to Groq. Remove sensitive details first. Check provider data settings before using real client material.

<details>
<summary><strong>Environment variables</strong> · Local, cloud and email settings</summary>

Start with [.env.example](.env.example). Only variables prefixed with `NEXT_PUBLIC_` belong in the browser.

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Server credential for live inference. |
| `GROQ_MODEL` | Model override. Defaults to `openai/gpt-oss-20b`. |
| `NEXT_PUBLIC_BRIEFREADY_SUPABASE` | Set to `0` for local accounts or `1` for Supabase. |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL for cloud mode. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public client key for cloud mode. |
| `BRIEFREADY_LIMIT_SECRET` | Server-only shared quota credential. Its digest must match the database entry. |
| `SUPABASE_SECRET_KEY` | Server-only credential for cloud account deletion. |
| `BRIEFREADY_SITE_URL` | Trusted public origin for Supabase recovery links. |
| `SMTP_URL` and `MAIL_FROM` | Mail transport and sender for local account email delivery. |

Restart the development server after editing the environment. Rebuild hosted releases when public variables change.

</details>

<details>
<summary><strong>Production and database setup</strong> · SQLite, Supabase and Vercel</summary>

For a local production build, run `npm run build` and then `npm start`. SQLite stores local accounts and project data in `.briefready/history.sqlite`. Passwords use salted scrypt hashes. Request text is stored in plaintext. Restrict access to the database and use a persistent disk.

For a new cloud deployment, follow the [cloud release guide](docs/cloud-release.md).

1. Apply the [history migration](supabase/migrations/20261218061912_briefready_history.sql) and [shared quota migration](supabase/migrations/20261219062013_shared_analysis_limits.sql) to the intended Supabase project.
2. Register the digest of your quota secret as described in [Shared analysis limits](docs/cloud-release.md#shared-analysis-limits). Keep the original secret on the server.
3. Configure [password recovery](docs/cloud-release.md#password-recovery) and the production domain.
4. Set the production environment variables and deploy. The [build guard](next.config.ts) checks for missing analysis and cloud settings. It cannot determine whether their values are valid.

Switching storage modes does not migrate existing accounts or merge project histories. Keep the original database available.

</details>

## Architecture

```mermaid
flowchart LR
    A[Client request] --> B{Prepared example?}
    B -->|Yes| C[Prepared findings]
    B -->|No| D[Analysis API]
    D -->|Recognised request| E[Local rules]
    D -->|Needs model| F[Cache and quota checks]
    F -->|New job| G[Groq]
    E --> H[Evidence validation]
    G --> H
    F -->|Cached result| I[Review]
    C --> I
    H --> I
    I --> J[Brief and exports]
    I -->|Signed in| K[(SQLite or Supabase)]
```

| Layer | Technology | Entry point |
| --- | --- | --- |
| Workspace | Next.js 16, React 19, TypeScript, Inter | [Workspace](src/features/review/Workspace.tsx) · [Styles](src/app/briefready.css) |
| Review | Decision cards, reply comparisons and Scope Forks | [Assembly](src/features/review/Assembly.tsx) |
| Analysis | Next.js route handlers, local rules and Groq | [API](src/app/api/analyse/route.ts) · [Extraction](src/lib/ai/groq.ts) |
| Evidence | Zod schemas, source offsets and conflict rules | [Validation](src/lib/domain/brief.ts) · [Conflicts](src/lib/domain/scope-conflicts.ts) |
| Readiness and export | Priority groups, dependency links and document composition | [Project logic](src/features/review/project.ts) |
| Identity and storage | SQLite or Supabase Auth and Postgres | [Account API](src/app/api/account/route.ts) · [Database diagrams](docs/architecture.md) |
| Quality checks | Vitest and Playwright | [Unit tests](tests/unit) · [Browser scenarios](tests/e2e) |

<details>
<summary><strong>Analysis API</strong> · Request example, response fields and failure handling</summary>

With the app running, this example exercises the local list parser.

```sh
curl -sS http://localhost:3000/api/analyse \
  -H 'Content-Type: application/json' \
  -d '{"text":"Add a gallery, a blog and a contact form."}'
```

A successful response includes three main fields.

| Field | Meaning |
| --- | --- |
| `findings` | Decisions with IDs, categories, statuses and statements. Evidence includes the source ID, exact quote and character offsets. Missing items have no quote. |
| `questions` | Clarification questions linked to findings by ID. |
| `estimation` | Readiness, unresolved counts and blockers with reasons, questions and affected IDs. |

The server validates the input before reserving provider capacity. For a throttled response, respect the `Retry-After` header. The [limiter](src/lib/server/analysis-limit.ts) tracks session and shared capacity.

</details>

## Privacy and recovery

> [!WARNING]
> Remove credentials, personal identifiers and confidential material before submission. A guest session can still make a live provider request. Signed-in live submissions can save the original message even if analysis later fails.

- Input is limited to 10,000 characters. After a failed analysis, retry, draft manually or choose **Start local review** when available. Check the 30 or fewer unconfirmed excerpts against the original for omissions.
- Exact quotations establish where wording came from. They cannot prove that the interpretation is right. Review missing decisions, conflicts and checklist suggestions before sharing.
- Live analysis allows 4 jobs per browser session and 12 total per rolling minute. Each job can use two provider calls. [Configure Supabase shared limits](docs/cloud-release.md#shared-analysis-limits) for multiple instances. Standalone mode without a limit secret enforces both caps per process. Local rules and cache hits consume no slots.
- A worker can hold up to 64 successful analysis results, including evidence quotes, in memory for 30 seconds. Reuse requires the same session cookie, model and exact request. Avoid pasting secrets.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| The example uses prepared findings | Select **Use live analysis** before editing the request. |
| An estimate still shows blockers | Expand **What blocks the estimate?** and check for unanswered dependencies or reopened decisions. |
| A deliverable is absent from the checklist | Check that it is confirmed, eligible and selected. Look for a conflict or a later-phase qualifier. |
| The preview differs from the edited brief | Review the latest decisions and compare your manual text before rebuilding. |
| The server returns 400 or 413 | Check the JSON body, remove empty input and keep the text within the size limit. |
| The retry button counts down | Wait for the indicated quota window. You can draft manually in the meantime. |
| A quote cannot be matched safely | Compare the original text with the proposed wording. Retry or start a local review. |
| The quota service is unavailable | Check the server logs, shared quota migration and matching secret digest. Redeploy after changing hosted variables. |
| Live analysis times out | Keep the request, try a shorter section or use local review. Check the resulting excerpts for omissions. |

## Evaluation

The Round 3 commitments covered extraction accuracy, estimation blockers and revision history. The [20-decision scenario](tests/e2e/revisions.spec.ts) covers question ordering and linked blockers. The [review scenarios](tests/e2e/review.spec.ts) cover reply changes and export eligibility.

<details>
<summary><strong>Recorded extraction results and pilot simulation</strong> · Scope and limitations</summary>

The [recorded evaluation](fixtures/requests/evaluation-results.json) completed all [100 frozen synthetic requests](fixtures/requests/round3.jsonl) using the local parser, with **zero Groq calls**. The templates were known during development. These figures describe the recorded snapshot. They do not establish Groq accuracy or performance on unfamiliar requests.

| Measure | Result |
| --- | --- |
| Explicit deliverables recovered | 250/250 (100%) |
| Unsupported confirmed deliverables | 0 |
| Duplicate matches | 0 |
| Evidence, status and category | 310/320 matches for each measure |
| Omitted labels | 10 instances of “Keep it modern” |
| Failed requests | 0 |

The separate six-request wording test matched **15/18 checks**, including **10/12 deliverable checks**, before fixes. Five requests used Groq. After fixes, two requests completed with 6/6 checks matched before a rate limit stopped the rerun. A complete post-fix result and a Groq-only score remain unavailable.

See the [technical evaluation](docs/technical-evaluation.md) for scoring and omissions, and the [progress log](docs/round-progress.md) for earlier runs.

### Usability pilot

The [simulation](tests/e2e/pilot-synthetic.md) used synthetic sessions. Three of five completed unaided, below the target of four. The simulated median time reduction was 36% across four completed pairs. A [pilot with real users](REVIEW-PILOT.md) remains outstanding.

</details>

## Development checks

Install Google Chrome and leave port 3100 free. The browser suite starts the production build with isolated account storage.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

To refresh the desktop screenshots and mobile walkthrough after building, run this in a POSIX shell.

```sh
CAPTURE_DEMO=1 npm run test:e2e -- demo.spec.ts --grep "capture README clinic journey|clinic review with keyboard at 375px"
```

In PowerShell, use

```powershell
$env:CAPTURE_DEMO = "1"
try { npm run test:e2e -- demo.spec.ts --grep "capture README clinic journey|clinic review with keyboard at 375px" }
finally { Remove-Item Env:CAPTURE_DEMO }
```

## Roadmap and contributors

The [milestone roadmap](docs/roadmap.md) covers release preparation, unfamiliar request wording, client handoff and clearer dependency paths. The [architecture guide](docs/architecture.md) includes the request flow and database relationships.

Before submitting a change, use synthetic examples, keep client data and credentials out of the repository, and include a regression case for any change to evidence, readiness or export behavior.

---

<p align="center">
  <strong>Built by Binary Beans</strong><br/>
  Rwitabrato Hanpal &amp; Anushka Ghosh<br/><br/>
  <a href="LICENSE">MIT License</a> · <a href="https://briefready-olive-tau.vercel.app">Open BriefReady</a> · <a href="#briefready">Back to top</a>
</p>
