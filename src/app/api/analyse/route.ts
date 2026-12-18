import { estimation, liveProject } from "../../../features/review/project";
import { analyse, structuredRequest, IncompleteOutput, InvalidEvidence, InvalidJson, ProviderError } from "../../../lib/ai/groq";
import { sourceSchema } from "../../../lib/domain/brief";

// Per-instance budget; use a shared deployment limit when scaling beyond one instance.
let reset = 0, calls = 0, providerRetryAt = 0;

function providerLimit() {
  const seconds = Math.ceil((providerRetryAt - Date.now()) / 1000);
  if (seconds <= 0) return Response.json({error:"Provider limit reached. Try again later."}, {status:429});
  const error = `Provider limit reached. Retry in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`;
  return Response.json({error}, {status:429, headers:{"Retry-After":String(seconds)}});
}

const failures=new Map<number,number>();
const timings = new Map<number,number[]>();
// In-flight repeats share one budget slot. Never retain completed requests.
const pending = new Map<string,Promise<Response>>();

export async function POST(req: Request) {
  const start = performance.now();
  const response = await handleAnalysis(req);
  const status = response.status;
  const elapsed=performance.now()-start;
  response.headers.set("Server-Timing","analysis;dur="+elapsed.toFixed(1));
  const samples=timings.get(status) ?? [];
  samples.push(elapsed);
  if(samples.length>100) samples.shift();
  timings.set(status,samples);
  if(!response.ok) {
    const count=(failures.get(status) ?? 0)+1;
    failures.set(status,count);
    if(process.env.NODE_ENV==="production") console.warn("Analysis failed",{
      status,count,elapsedMs:Math.round(elapsed),retryAfter:response.headers.get("Retry-After")
    });
  }
  if (process.env.NODE_ENV === "production") {
    const sorted=[...samples].sort((a,b)=>a-b);
    const percentile=(q:number)=>Math.round(sorted[Math.ceil(q*sorted.length)-1]);
    console.info("Analysis latency", {status,count:samples.length,p50Ms:percentile(.5),p95Ms:percentile(.95)});
  }
  return response;
}

async function handleAnalysis(req: Request) {
  const error = (message: string, status: number) => Response.json({error:message},{status});
  let text: string;
  try {
    const reader = req.body?.getReader();
    if (!reader) return error("Paste a request first.",400);
    const chunks = [];
    let bytes = 0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 64000) { await reader.cancel(); return error("Request too large.",413); }
      chunks.push(value);
    }
    text = sourceSchema.parse({ id:"request",kind:"request",text:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))).text }).text;
  } catch { return error("Use 1–10,000 characters.",400); }
  if (!process.env.GROQ_API_KEY || Date.now()<providerRetryAt) {
    try {
      const local=structuredRequest(text);
      if(local) return resultWithEstimate(text,local);
    } catch {
      return error("Could not verify the draft. Check the original request.",502);
    }
    return Date.now()<providerRetryAt ? providerLimit() : error("Analysis is not configured.",503);
  }
  if (Date.now() >= reset) { reset = Date.now()+60000; calls = 0; }
  const existing=pending.get(text);
  if(existing) return (await existing).clone();
  if (++calls > 12) {
    const seconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return Response.json({error:`Analysis limit reached. Retry in ${seconds} seconds.`},
      {status:429, headers:{"Retry-After":String(seconds)}});
  }
  const work=infer(text).finally(()=>pending.delete(text));
  pending.set(text,work);
  return (await work).clone();
}

function resultWithEstimate(text:string,draft:Awaited<ReturnType<typeof analyse>>) {
  const project=liveProject(text,draft);
  return Response.json({...draft,estimation:estimation(project.pieces,{})},{headers:{"Cache-Control":"no-store"}});
}

async function infer(text:string) {
  const error = (message:string,status:number)=>Response.json({error:message},{status});
  try {
    return resultWithEstimate(text,await analyse(text));
  }
  catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return error("Analysis timed out.", 504);
    if (e instanceof ProviderError) {
      if(process.env.NODE_ENV==="production") console.warn("Provider failure",{status:e.status,retryAfter:e.retryAfter});
      if (e.status === 429) {
        const delay=Number.isFinite(e.retryAfter) && e.retryAfter>0 ? Math.min(e.retryAfter,86400) : 30;
        providerRetryAt=Math.max(providerRetryAt,Date.now()+delay*1000);
        return providerLimit();
      }
      if ([400, 401, 403, 404].includes(e.status)) return error("Check the analysis provider configuration.", 503);
      return error("Analysis is temporarily unavailable.", 503);
    }
    if (e instanceof TypeError && e.message === "fetch failed")
      return error("Could not connect to the analysis provider.", 503);
    if (e instanceof InvalidEvidence)
      return error("A quote could not be matched safely. Retry or review the original wording manually.", 502);
    if (e instanceof IncompleteOutput)
      return error("The analysis was cut short. Try a shorter request or start a manual draft.", 502);
    if (e instanceof InvalidJson || e instanceof SyntaxError)
      return error("Could not verify the provider’s JSON. Retry or start a manual draft.", 502);
    return error("Could not verify the provider’s draft. Retry or start a manual draft.", 502);
  }
}
