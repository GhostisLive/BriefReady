# BriefReady • Three-minute walkthrough

The desktop and mobile screenshots use a synthetic clinic request with a fixed analysis response. To refresh them after a production build, set `$env:CAPTURE_DEMO="1"` in PowerShell and run `npm.cmd run test:e2e -- demo.spec.ts`.

Open a fresh session. On the [welcome screen](demo/00-welcome.png), choose **Try the clinic example offline**. This rehearses the workflow with prepared findings. The screenshots show the separate test run with the same scenario entered through the live request form.

For a phone demonstration, follow [Welcome](demo/00-welcome-mobile.png) → [Request](demo/01-request-mobile.png) → [Compare meanings](demo/02-comparison-mobile.png) → [Review](demo/03-review-mobile.png) → [Acceptance](demo/04-answer-mobile.png) → [Revision](demo/04-revision-mobile.png) → [Brief](demo/05-brief-mobile.png).

### 0:00–0:25 · [Request](demo/01-request.png)

“A clinic asks us to build a website with a contact form and let patients book appointments. Before we estimate, what exactly happens when a patient picks a time? That one answer could change the work considerably. We’ll use a prepared example so you can follow the same request throughout.”

Point to the offline notice and the original wording. Select **Find the missing pieces**, then **Review next** to focus on booking.

### 0:25–1:05 · [Compare meanings](demo/02-comparison.png)

“The contact form is explicit. The launch date is missing. Booking is different. We have the exact phrase here, but it supports two readings. A patient could send a preferred time and wait for staff to call. Or the clinic could show live availability and reserve a slot immediately. I’ve marked the second option as a working interpretation. We still need the client to decide.”

Trace the highlighted phrase to the alternatives. Choose **Reserve a slot**, expand **Scope impact**, then use **Copy question** beside the clarification heading. Pause for the audience to read both options.

### 1:05–1:40 · [Check evidence](demo/03-review.png)

“We ask what happens after a patient chooses a time. The clinic replies, ‘Collect preferred times. Reception will call to confirm.’ That changes our working assumption. BriefReady flags this booking answer for a human check. The warning is conservative, so we compare both versions before accepting anything.”

Show the acknowledgement and disabled acceptance button. Check the wording, tick the acknowledgement, then select **Accept reviewed reply**.

### 1:40–2:10 · [Reviewed answer](demo/04-answer.png)

“After review, we can see the client’s exact words against the booking decision. We can reopen it if the client changes direction. The launch date is still outstanding. We can edit the remaining question and copy it into our conversation with the clinic.”

Point to the updated blocker count. Use **Review next** to show how the next unresolved decision is selected, then return to Appointment booking.

### 2:10–2:30 · [Compare a revision](demo/04-revision.png)

Choose **Add revised reply**. Replace “call” with “email” in the original sentence to demonstrate struck-through removals and underlined additions. Then enter “Reserve the selected slot immediately and send a confirmation.” Explain how a live calendar would change the estimate. Choose **Cancel revision** to keep the accepted call-back plan.

### 2:30–3:00 · [Brief and checklist](demo/05-brief.png)

“We can edit the draft before sharing it. The launch date stays open, and the live calendar we considered never becomes a commitment. For the checklist, we choose each deliverable against its evidence. Here I’ve checked only the website and contact form. Including the reviewed booking reply requires a separate decision.”

Select **Open project brief**, choose **Preview**, check the website and contact form, then use **Copy everything** or **Download for Word**. Close with “We have the agreed work, the client’s wording, and one remaining question before we estimate.”
