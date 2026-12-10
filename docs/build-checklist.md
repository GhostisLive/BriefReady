# Build checklist

- [ ] Verify hackathon build window, submission format and official rubric.
- [x] Initialize Next.js/TypeScript, pin dependencies and add scripts.
- [x] Define Zod contracts and 30 synthetic labelled fixtures.
- [x] Implement exact evidence validation and confirmed-only export.
- [ ] Verify provider model, JSON support, retention, quotas and timeout behavior.
- [ ] Implement bounded server endpoint with server-only credentials.
- [ ] Build paste, source review, editable findings and copy workflow.
- [ ] Add up to three Scope Forks and reviewed client-answer records.
- [ ] Check contradiction handling, branch leakage and failed inference recovery.
- [ ] Run unit/browser tests, production build and accessibility checks.
- [ ] Record measured accuracy, recall, latency and known failures.
- [ ] Rehearse the three-minute demo and maintain actual contribution records.

## Implementation phases

Work through phases 1–4 to deliver the core paste–review–copy flow. Add Scope Forks and client replies once that flow passes its acceptance checks.

| Phase | Work | Exit check |
| --- | --- | --- |
| 1. Establish the baseline | Verify the event deadline and submission rules. Initialize one Next.js app with TypeScript and scripts for tests, lint, type checking and production builds. Check the proposed provider's model, structured output, quotas and retention terms. | A clean checkout builds and runs. Record provider and event constraints, including anything still unverified. |
| 2. Define evidence and exports | Define Zod schemas for immutable sources, findings and evidence offsets. Label 30 synthetic requests, including the booking example. Implement pure functions for quote validation, question priority and confirmed deliverable export. | Tests reject invalid offsets and references, preserve negation and contradictions, and exclude unsupported deliverables. Missing fields display “To be confirmed”. |
| 3. Connect inference | Implement the server-only provider adapter and POST /api/analyse. Bound inputs and outputs, validate model results, set a timeout and rate limit requests. Keep keys server-side and request bodies out of logs. | Exercise empty and oversized requests, malformed model output, timeout and provider failure. Verify one live request when credentials are available and identify mocked checks separately. |
| 4. Ship the core review flow | Add the external-processing notice, paste form, immutable source panel, evidence inspection, editable brief, prioritized questions and copy actions. Preserve session work through failures and offer retry or manual drafting. | In a browser, paste a request, inspect a quote, edit a finding and copy each output. Check keyboard use, mobile layout, clipboard fallback and recovery after failed inference. |
| 5. Resolve ambiguous scope | Add up to three Scope Forks with no default choice. Capture client replies as linked sources, require review before updating findings and preserve contradictory evidence. | Use the booking fixture to test both interpretations, “Something else” and “Not decided”. An unchosen branch never reaches the checklist. A contradictory reply stays flagged after review. |
| 6. Evaluate and rehearse | Run the labelled suite, browser checks, lint, type checks and production build. Record exact evidence matches, unsupported confirmations, explicit requirement recall, branch leakage and measured latency. Rehearse the three-minute demo. | Compare results with the product targets of 100% exact matches, zero unsupported confirmations, at least 90% recall and zero branch leakage. Record failures and actual contributions alongside the demo. |

Use the product plan's approximate time budget: 15% for setup, 35% for extraction and validation, 25% for review UI and 25% for evaluation and demo. If time tightens, narrow Phase 5 before cutting core recovery or evaluation.

### Phase 1 constraints

- The repository does not identify the official event rules. Deadline, submission format and rubric remain open until the organizer's brief is available.
- Groq lists `openai/gpt-oss-20b` with [strict JSON Schema output](https://console.groq.com/docs/structured-outputs). All schema properties must be required. Evidence validation still belongs in the application.
- Published [rate limits](https://console.groq.com/docs/rate-limits) vary by plan and organization. Check account limits before live evaluation and handle HTTP 429 in Phase 3.
- Groq documents retention exceptions for abuse investigations and some API features. Check the organization's Data Controls before sending client text. [Groq data policy](https://console.groq.com/docs/your-data)
