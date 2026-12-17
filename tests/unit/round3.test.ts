import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { analyse, ProviderError } from "../../src/lib/ai/groq";

const raw = readFileSync("fixtures/requests/round3.jsonl","utf8");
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
it.skipIf(process.env.TEST_ROUND3 !== "1")("scores distinct findings on frozen requests",async()=>{
  expect(createHash("sha256").update(raw).digest("hex")).toBe(hash);
  let evidence=0, status=0, category=0, recalled=0, total=0, explicit=0, failures=0;
  const omissions:string[]=[], duplicates:string[]=[], unsupported:string[]=[];
  function report(requests:number) {
    console.info(JSON.stringify({requests,total,evidence,status,category,recalled,explicit,failures,omissions,duplicates,unsupported}));
  }
  for (const [index,{text,labels}] of rows.entries()) {
    let findings: Awaited<ReturnType<typeof analyse>>["findings"] = [];
    for (let attempt=0;attempt<3;attempt++) {
      try { findings=(await analyse(text)).findings; break; }
      catch(error) {
        if (error instanceof ProviderError && error.status===429 && attempt<2) {
          const seconds = error.retryAfter || 60;
          console.info("Rate limit at request", index+1, "retry delay in seconds", seconds);
          await new Promise(resolve=>setTimeout(resolve,seconds*1000));
          continue;
        }
        console.info("Failed",index+1, error instanceof ProviderError ? error.status : error instanceof Error && error.name);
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
    if ((index+1)%10===0) report(index+1);
    await new Promise(resolve=>setTimeout(resolve,2100));
  }
  expect(failures).toBe(0);
  expect(recalled/explicit).toBeGreaterThanOrEqual(0.9);
  expect(unsupported).toHaveLength(0);
},3600000);
