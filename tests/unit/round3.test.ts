import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { expect, it } from "vitest";
import { analyse, ProviderError } from "../../src/lib/ai/groq";

const raw = readFileSync("fixtures/requests/round3.jsonl","utf8").replace(/\r\n/g,"\n");
type Row = { text:string; labels:[string,string,string][] };
const rows: Row[] = raw.trim().split("\n").map(line=>JSON.parse(line));
const hash = "deae11db60b3ba5d5e90398bdc9250e4d0be8f6acb18e06b25d6cd030f5c57ae";
it("pins the cross-industry evaluation set",()=>{
  expect(createHash("sha256").update(raw).digest("hex")).toBe(hash);
  expect(new Set(rows.map(row=>row.text)).size).toBe(100);
  for (const row of rows) for (const [quote] of row.labels) expect(row.text).toContain(quote);
});

const normalize = (s:string) => s.toLowerCase().trim().replace(/[.;!]$/,"")
  .replace(/^(add|publish|display|show|include|provide) /,"").replace(/^the /,"");
const offline = process.env.ROUND3_CACHED_ONLY === "1";
it.skipIf(!offline && process.env.TEST_ROUND3 !== "1")("scores distinct findings on frozen requests",async()=>{
  expect(createHash("sha256").update(raw).digest("hex")).toBe(hash);
  const fingerprint = createHash("sha256").update(hash).update(process.env.GROQ_MODEL || "openai/gpt-oss-20b");
  for (const file of ["src/lib/ai/groq.ts","src/lib/domain/brief.ts","src/lib/domain/scope-conflicts.ts"])
    fingerprint.update(readFileSync(file));
  const version=fingerprint.digest("hex").slice(0,16);
  const directory = ".briefready/benchmarks/" + version;
  const timings:number[]=[];
  let providerRequests=0;
  const errors:{request:number;reason:string}[]=[];
  mkdirSync(directory,{recursive:true});
  let evidence=0, status=0, category=0, recalled=0, total=0, explicit=0, failures=0;
  const omissions:string[]=[], duplicates:string[]=[], unsupported:string[]=[];
  function report(requests:number) {
    const sorted=[...timings].sort((a,b)=>a-b);
    const latency=(p:number)=>sorted[Math.ceil(sorted.length*p)-1] ?? null;
    const summary={version,hash,model:process.env.GROQ_MODEL || "openai/gpt-oss-20b",requests,providerRequests,
      total,evidence,status,category,recalled,explicit,recall:explicit?recalled/explicit:null,failures,errors,
      latencyMs:{samples:sorted.length,p50:latency(.5),p95:latency(.95)},omissions,duplicates,unsupported};
    writeFileSync(directory+"/report.json",JSON.stringify(summary,null,2)+"\n");
    console.info(JSON.stringify(summary));
  }
  for (const [index,{text,labels}] of rows.entries()) {
    let findings: Awaited<ReturnType<typeof analyse>>["findings"] = [];
    const path = directory + "/" + index + ".json";
    const cached = (offline || process.env.RESUME_ROUND3==="1") && existsSync(path);
    if (offline && !cached) {
      report(index);
      throw new Error("Incomplete benchmark. Resume with RESUME_ROUND3=1 and TEST_ROUND3=1.");
    }
    const meta=path+".metrics";
    let usedProvider=false;
    if(cached) {
      findings=JSON.parse(readFileSync(path,"utf8"));
      if(existsSync(meta)) {
        const metrics=JSON.parse(readFileSync(meta,"utf8"));
        timings.push(metrics.elapsed);
        if(metrics.provider) providerRequests++;
      }
    }
    else for (let attempt=0;attempt<3;attempt++) {
      try {
        const usage={variant:"standard" as const,tokens:0,responses:0};
        const start=performance.now();
        findings=(await analyse(text,usage)).findings;
        const elapsed=Number((performance.now()-start).toFixed(3));
        timings.push(elapsed);
        usedProvider=usage.responses>0;
        if(usedProvider) providerRequests++;
        writeFileSync(meta,JSON.stringify({elapsed,provider:usedProvider}));
        writeFileSync(path,JSON.stringify(findings));
        break;
      }
      catch(error) {
        errors.push({request:index+1,reason:error instanceof ProviderError?"HTTP "+error.status:error instanceof Error?error.name:"unknown"});
        if (error instanceof ProviderError && error.status===429 && attempt<2) {
          const seconds = Math.max(error.retryAfter || 60, 30 * (attempt+1));
          // Each analysis needs two calls. Pause long quota waits instead of repeatedly starting over.
          if (seconds > 120) { report(index); throw error; }
          console.info("Rate limit at request", index+1, "retry delay in seconds", seconds);
          await new Promise(resolve=>setTimeout(resolve,seconds*1000));
          continue;
        }
        if (error instanceof ProviderError) { report(index); throw error; }
        console.info("Failed",index+1, error instanceof Error && error.name);
        failures++;
        break;
      }
    }
    const supported = findings.filter(f=>f.evidence.length);
    const matches = (quote:string) => supported.filter(f=>f.evidence.some(e=>
      text.slice(e.start,e.end)===e.quote && normalize(e.quote)===normalize(quote)));
    for (const [quote,state,kind] of labels) {
      const hits=matches(quote);
      total++;
      if (hits.length) evidence++;
      else omissions.push((index+1)+" "+quote);
      if (hits.some(f=>f.status===state)) status++;
      if (hits.some(f=>f.category===kind)) category++;
      for (const extra of hits.slice(1)) duplicates.push((index+1)+" "+extra.statement);
      if (kind==="deliverable") {
        explicit++;
        if (hits.some(f=>f.status===state && f.category===kind)) recalled++;
      }
    }
    for (const f of findings) if (f.status==="confirmed" && f.category==="deliverable" &&
      !labels.some(([q,,kind])=>kind==="deliverable" && matches(q).includes(f)))
      unsupported.push((index+1)+" "+f.statement);
    if (!offline || (index+1)%10===0) report(index+1);
    if (usedProvider) await new Promise(resolve=>setTimeout(resolve,18000));
  }
  expect(failures).toBe(0);
  expect(recalled/explicit).toBeGreaterThanOrEqual(0.9);
  expect(unsupported).toHaveLength(0);
},7200000);
