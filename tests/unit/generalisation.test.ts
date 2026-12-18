import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { expect, it } from "vitest";
import { analyse, ProviderError } from "../../src/lib/ai/groq";

type Draft = Awaited<ReturnType<typeof analyse>>;
const expected: Record<string, string> = {
  deliverable:"confirmed/deliverable", timing:"confirmed/timing",
  constraint:"confirmed/constraint", dependency:"confirmed/dependency",
  option:"unclear/scope", budget:"unclear/constraint", target:"unclear/timing",
};

function score(checks: string[], draft: Draft) {
  const used = new Set<string>();
  return checks.filter(check => {
    const [kind, anchors] = check.split(":");
    const matches = (finding: Draft["findings"][number]) => {
      const evidence = finding.evidence.map(e=>e.quote).join(" ").toLowerCase();
      return anchors.split("~").every(value=>evidence.includes(value.toLowerCase()));
    };
    const match = draft.findings.find(f => {
      if (used.has(f.id) || !matches(f)) return false;
      if (kind==="fork") return !!f.fork && f.status==="unclear";
      if (kind==="conflict") return f.conflict && f.status==="unclear";
      return !f.conflict && f.status+"/"+f.category === expected[kind];
    });
    if (!match) return true;
    used.add(match.id);
    return false;
  });
}

const holdout=process.env.TEST_HOLDOUT==="1";
it.skipIf(!holdout && process.env.TEST_GENERALISATION !== "1")("checks independent synthetic requests across domains", async()=>{
  const input = readFileSync(holdout?"fixtures/requests/holdout.tsv":"fixtures/requests/generalisation.tsv","utf8");
  const rows = input.trimEnd().split(/\r?\n/).slice(1).map(row=>row.split("\t"));
  expect(new Set(rows.map(row=>row[1])).size).toBe(holdout?6:100);
  const hash = createHash("sha256").update(input).update(process.env.GROQ_MODEL || "openai/gpt-oss-20b");
  for (const path of ["src/lib/ai/groq.ts","src/lib/domain/brief.ts","src/lib/domain/scope-conflicts.ts",__filename])
    hash.update(readFileSync(path));
  mkdirSync("test-results",{recursive:true});
  const path = "test-results/generalisation-"+hash.digest("hex").slice(0,12)+".jsonl";
  const completed = existsSync(path) ? readFileSync(path,"utf8").trim().split("\n").filter(Boolean).length : 0;
  console.info(path, "resuming at", completed);
  for (const [index,[domain,request,labels]] of rows.entries()) {
    if (index < completed) continue;
    const checks = labels.split("|");
    const usage = {variant:"standard" as const,tokens:0,responses:0};
    const start = Date.now();
    let draft: Draft = {questions:[],findings:[]};
    let failure;
    for (let attempt=0; ;attempt++) {
      try {
        draft = await analyse(request.replaceAll("\\n","\n"),usage);
        break;
      } catch (error) {
        if (error instanceof ProviderError && error.status===429 && attempt<3 && error.retryAfter<=120) {
          await delay(1000*(error.retryAfter || 30)+1000);
          continue;
        }
        if (error instanceof ProviderError || error instanceof TypeError) throw error;
        failure = error instanceof Error ? error.name : "Unknown";
        break;
      }
    }
    const missed = score(checks,draft);
    appendFileSync(path,JSON.stringify({index,domain,checks,missed,usage,failure,draft})+"\n");
    console.info(index+1,domain,missed,usage.tokens);
    if (index+1<rows.length) await delay(Math.max(0,usage.tokens*8-Date.now()+start));
  }
  const results = readFileSync(path,"utf8").trim().split("\n").map(line=>JSON.parse(line));
  expect(results.length).toBe(holdout?6:100);
  console.info("missed",results.flatMap(r=>r.missed).length,"of",results.flatMap(r=>r.checks).length);
  if(holdout) expect(results.flatMap(r=>r.missed)).toEqual([]);
}, 5400000);
