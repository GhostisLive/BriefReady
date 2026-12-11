import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { analyse } from "../../src/lib/ai/groq";

it.skipIf(process.env.TEST_LIVE_GROQ !== "1")("evaluates Groq against the labelled requests", async () => {
  const rows = readFileSync("fixtures/requests/labels.tsv", "utf8").trimEnd().split("\n").slice(1);
  let matched = 0;
  let recalled = 0;
  let explicit = 0;
  let completed = 0;
  let unexpectedChecklistItems = 0;
  let punctuationOnly = 0;
  let checkedFixtures = 0;
  const durations: number[] = [];
  for (const row of rows) {
    const [request, status, category, quote, checklist] = row.split("\t");
    if (status === "confirmed") explicit++;
    const start = Date.now();
    try {
      let draft;
      for (let attempt = 0; ; attempt++) {
        try {
          draft = await analyse(request);
          break;
        } catch (error) {
          const limited = error instanceof Error && error.message === "Groq HTTP 429";
          const disconnected = error instanceof TypeError && error.message === "fetch failed";
          if ((!limited && !disconnected) || attempt >= 2) throw error;
          await new Promise(resolve => setTimeout(resolve, limited ? 60000 : 2000));
        }
      }
      completed++;
      durations.push(Date.now() - start);
      const found = draft.findings.some(f => f.status === status && f.category === category &&
        (!quote || f.evidence.some(e => e.quote.includes(quote))));
      // The missing-detail cases may also name legitimate deliverables outside their single label.
      if (status !== "missing" || /^(Sample copy:|The mockup says|Placeholder text:|Our test banner)/.test(request)) {
        checkedFixtures++;
        const unexpected = draft.findings.filter(f => f.status === "confirmed" &&
          f.category === "deliverable" && f.statement !== checklist);
        unexpectedChecklistItems += unexpected.length;
        for (const f of unexpected) {
          const punctuationMismatch = Boolean(checklist) && f.statement.replace(/[.!?]$/, "") === checklist.replace(/[.!?]$/, "");
          if (punctuationMismatch) punctuationOnly++;
          console.info("Unexpected candidate", {request, expected:checklist, actual:f.statement, evidence:f.evidence, punctuationMismatch});
        }
      }
      if (found) matched++;
      if (found && status === "confirmed") recalled++;
      if (!found) console.info("Label mismatch:", request);
    } catch (error) {
      console.info("Evaluation failed:", request, error instanceof Error ? error.message : "unknown error");
    }
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
  console.info({ completed, fixtures:rows.length, matched, recalled, explicit, checkedFixtures, unexpectedChecklistItems, punctuationOnly,
    medianValidatedLatencyMs:durations.sort((a,b)=>a-b)[Math.floor(durations.length/2)] });
  expect(completed).toBe(rows.length);
  expect(unexpectedChecklistItems - punctuationOnly).toBe(0);
  expect(recalled / explicit).toBeGreaterThanOrEqual(0.9);
}, 1100000);
