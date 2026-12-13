# Review and pilot checks

## Local walkthrough

Use the bakery example for offline review. Edit a finding and verify its source highlight survives. Edit questions under Assembly and check that visual preferences come last. Record a reply and compare it with the source before accepting it. The conflict warning uses wording and category cues and can miss contradictions or flag compatible replies. Review every reply.

On Brief, choose deliverables individually before copying the checklist. A reviewed reply about a deliverable or fork needs an additional explicit check. Common negative wording is excluded conservatively. Working fork choices never populate exports. If the brief was edited manually, regenerate only after saving any edits you want to keep. Refresh clears the session.

After an analysis failure, Draft manually opens an editable copy of the request without additional inference. Remove sensitive details before any live request. Check [Groq data controls](https://console.groq.com/docs/your-data) and the actual organization settings before release.

## Five-person pilot protocol

No pilot results have been recorded. Use two comparable synthetic requests, each with an explicit deliverable, an ambiguous requirement, a missing deadline and a scripted clarification. Alternate which request is used in the app and which method goes first. Provide the clarification at the same point in each task. Use a blank document for the manual condition.

Time each run from reading the request through copying a brief, checklist and outstanding questions. Include inference time. Count completion only if the participant incorporates the reply, keeps missing details unresolved and omits unchosen alternatives. Record help and failures separately. Do not collect client text or participant names.

Use the [session sheet](tests/e2e/pilot.md) for the prompts, assigned order, timing and feedback. Keep one local copy for all five sessions. Share only anonymous aggregate results and feedback with permission.

Report unaided completions out of five. For participants who finish both tasks, report the paired sample size, both medians and 100 × (manual median − app median) / manual median. Report incomplete runs separately. Targets are four unaided completions and a 30% reduction. This is a small directional pilot.

Run the separate live fixture evaluation described in the README only with permission to send synthetic requests to Groq. Record the model, date, completed count, failures, label matches, explicit recall and median validated latency. Inspect additional confirmations manually for unsupported claims. A passing label check alone cannot establish precision.
