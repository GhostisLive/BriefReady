# Pilot session sheet

Follow [the pilot protocol](../../REVIEW-PILOT.md). Status: pending recruitment. All rows are unmeasured.

Give the participant only the assigned prompt and the task. Use a blank document for manual drafting. For the app, start on Request with live analysis. Start the clock when the participant reads the prompt. Include processing time.

**Task** — Prepare a brief, a checklist of confirmed work and questions for the client. Ask the facilitator a question about how the feature should work. Incorporate the reply and copy all three outputs. Say when you are finished.

| Prompt | Request to show | Facilitator reply to give after the feature question |
| --- | --- | --- |
| A | Build a clinic website with a contact form. Let patients book appointments. | Collect preferred times. Reception will call to confirm. |
| B | Build a studio website with a price list. Let customers book lessons. | Show available lesson times and reserve a slot immediately. |

Stop at the final copy. Check that the brief reflects the reply, the launch date is unresolved and no speculative work entered the checklist. Record any assistance. If the participant stops early, record the failure and leave the completion time empty. Ask “What took the most effort?” and “Where did you hesitate?” Record anonymous wording only.

## Recording and scoring

Copy this file outside the repository. Record positive seconds for completed tasks and leave incomplete times blank. Enter **yes** for unaided success or **no** for assisted or incomplete app runs. Leave the success field blank until the session ends. The scripted client reply is part of the task. Navigation hints count as assistance. Avoid pipe characters in notes.

Run `node tests/e2e/score-pilot.mjs ../pilot-local.md` from the repository root with the path to your copy. The calculator reports both targets only after all five sessions. Preserve participant comments separately from facilitator observations.

| ID | First → second | Manual seconds | App seconds | Unaided app success | Errors, help or incomplete tasks | Feedback |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Manual A → App B | | | | | |
| P2 | App A → Manual B | | | | | |
| P3 | Manual B → App A | | | | | |
| P4 | App B → Manual A | | | | | |
| P5 | Manual A → App B | | | | | |

Report unaided successes out of five and incomplete runs separately. For paired completions only, report sample size, both medians and percentage reduction calculated as 100 × (manual median − app median) / manual median. Targets are at least four unaided successes and at least 30% lower median time.

## First-use and phone observations

Start in a fresh browser session. Before giving any help, record the participant’s first action, where they pause, and which control they expect to use next. Keep the timed task above consistent across participants. After timing, ask the participant to revise one word in the accepted answer, explain what would change, then cancel the edit.

On a physical phone, record the model, browser and orientation. Check whether the keyboard covers the reply field or actions, whether tap targets are easy to distinguish, and whether the exported file opens. Use synthetic client details.

Ask after each session

- What did you expect to happen when you submitted the request?
- How did you decide which question to answer first?
- What changed when you accepted the reply? What still needs confirmation?
- Which step would you change, and why?

| Participant | Device and browser | Observed difficulty | Participant’s own words | Change made | Retest result |
| --- | --- | --- | --- | --- | --- |
| Notes for P1 | | | | | |
| Notes for P2 | | | | | |
| Notes for P3 | | | | | |
| Notes for P4 | | | | | |
| Notes for P5 | | | | | |
