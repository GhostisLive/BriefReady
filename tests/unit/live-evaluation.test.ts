import { ZodError } from "zod";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { exportBrief } from "../../src/lib/domain/brief";
import { analyse, ProviderError } from "../../src/lib/ai/groq";

it.skipIf(process.env.TEST_LIVE_GROQ !== "1")("evaluates Groq against the labelled requests", async () => {
  const language = process.env.EVAL_LANGUAGE || "baseline";
  const variant = process.env.EVAL_VARIANT || "standard";
  if (variant !== "standard" && variant !== "coverage") throw new Error("Unknown evaluation variant");
  const evaluation: Parameters<typeof analyse>[1] = {variant,tokens:0,responses:0};
  const file = language === "baseline" ? "labels" : "languages";
  const rows = readFileSync("fixtures/requests/"+file+".tsv","utf8").trimEnd().split("\n").slice(1)
    .filter(row=>language==="baseline" || row.split("\t")[5]===language);
  if (!rows.length) throw new Error("Unknown evaluation language");
  const failures: Record<string,number> = {};
  const failedFixtures = [];
  let spans = 0, exact = 0, leakage = 0;
  const mismatches: string[] = [];
  let matched = 0;
  let recalled = 0;
  let explicit = 0;
  let completed = 0;
  let unexpectedChecklistItems = 0;
  let punctuationOnly = 0;
  let checkedFixtures = 0;
  const durations: number[] = [];
  const review = [];
  for (const row of rows) {
    const [request, status, category, quote, checklist] = row.split("\t");
    if (status === "confirmed") explicit++;
    const start = Date.now();
    try {
      let draft;
      for (let attempt = 0; ; attempt++) {
        try {
          draft = await analyse(request,evaluation);
          break;
        } catch (error) {
          const limited = error instanceof ProviderError && error.status === 429;
          const disconnected = error instanceof TypeError && error.message === "fetch failed";
          if ((!limited && !disconnected) || attempt >= 2) throw error;
          await new Promise(resolve => setTimeout(resolve, limited ? (error.retryAfter || 60)*1000 : 2000));
        }
      }
      completed++;
      const output = exportBrief(draft,new Set(draft.findings.map(f=>f.id)));
      for (const f of draft.findings) {
        for (const e of f.evidence) {
          spans++;
          if (request.slice(e.start,e.end) === e.quote) exact++;
        }
        if (f.fork && Object.values(f.fork).some(value=>output.checklist.includes(value) || output.brief.includes(value))) leakage++;
      }
      review.push({request,confirmed:draft.findings.filter(f=>f.status==="confirmed").map(f=>[f.category,f.statement]),
        forks:draft.findings.filter(f=>f.fork).map(f=>f.fork)});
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
      if (!found) mismatches.push(request);
    } catch (error) {
      const cause = error instanceof ProviderError ? String(error.status) : error instanceof Error ? error.name : "unknown";
      failures[cause] = (failures[cause] ?? 0)+1;
      failedFixtures.push({request, cause, issues:error instanceof ZodError
        ? error.issues.map(({path,code}) => ({path,code})) : undefined});
    }
    if (row !== rows.at(-1)) await new Promise(resolve => setTimeout(resolve, 10000));
  }
  durations.sort((a,b)=>a-b);
  const middle = Math.floor(durations.length/2);
  const summary = { date:new Date().toISOString(), model:process.env.GROQ_MODEL || "openai/gpt-oss-20b", language, evaluation, failures, spans, exact, leakage, completed, fixtures:rows.length, matched, recalled, explicit, checkedFixtures, unexpectedChecklistItems, punctuationOnly,
    medianValidatedLatencyMs:completed ? (durations[middle]+durations[Math.floor((completed-1)/2)])/2 : null };
  mkdirSync("test-results",{recursive:true});
  writeFileSync("test-results/groq-"+language+"-"+variant+".json",JSON.stringify({summary,review,mismatches,failedFixtures},null,2));
  console.info(summary);
  expect(exact).toBe(spans);
  expect(leakage).toBe(0);
  expect(completed).toBe(rows.length);
  expect(unexpectedChecklistItems - punctuationOnly).toBe(0);
  expect(recalled / explicit).toBeGreaterThanOrEqual(0.9);
}, 1100000);
