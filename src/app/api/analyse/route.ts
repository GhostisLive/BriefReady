import { estimation, liveProject } from "../../../features/review/project";
import { analyseWithProvider, localAnalysis, IncompleteOutput, InvalidEvidence, InvalidJson, ProviderError } from "../../../lib/ai/groq";
import { sourceSchema } from "../../../lib/domain/brief";

import {analysisLimit,limited,digest,sessionId,sessionCookie} from "../../../lib/server/analysis-limit";

const cache=new Map<string,{body:string;expires:number}>();
const failures=new Map<number,number>();
const timings = new Map<number,number[]>();
// Each browser can reuse a verified response briefly on this worker.
const pending = new Map<string,Promise<Response>>();

export async function POST(req: Request) {
  const start = performance.now();
  const id=sessionId(req);
  const response = await handleAnalysis(req,digest(id));
  response.headers.set("Cache-Control","private, no-store");
  response.headers.append("Set-Cookie",sessionCookie+"="+id+"; Path=/; HttpOnly; SameSite=Lax"+
    (req.url.startsWith("https:")?"; Secure":""));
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

async function handleAnalysis(req: Request,visitor:string) {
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
  try {
    const local=localAnalysis(text);
    if(local) return resultWithEstimate(text,local);
  } catch {
    return error("Could not verify the draft. Check the original request.",502);
  }
  const key=digest(JSON.stringify([visitor,process.env.GROQ_MODEL,text]));
  const cached=cache.get(key);
  if(cached && cached.expires>Date.now()) {
    return new Response(cached.body,{headers:{"Content-Type":"application/json"}});
  }
  if(!process.env.GROQ_API_KEY) return error("Analysis is not configured.",503);
  const existing=pending.get(key);
  if(existing) return (await existing).clone();
  const work=reserveAndInfer(visitor,text,key).finally(()=>pending.delete(key));
  pending.set(key,work);
  return (await work).clone();
}

async function reserveAndInfer(visitor:string,text:string,key:string) {
  try {
    const limit=await analysisLimit(visitor);
    if(limit.seconds) return limited(limit);
  } catch (cause) {
    if(process.env.NODE_ENV==="production") console.warn("Analysis quota unavailable",{
      reason:cause instanceof Error && cause.message==="Missing limit configuration" ? "missing_configuration" :
        cause instanceof Error && cause.name==="TimeoutError" ? "timeout" : "shared_limit_error"
    });
    return Response.json({error:"Analysis quota service unavailable. Retry or draft manually."},{status:503});
  }
  const result=await infer(text,visitor);
  if(result.ok && cache.size<64 && !/\b(?:password|api[_ -]?key|secret|bearer|token)\b/i.test(text)) {
    const entry={body:await result.clone().text(),expires:Date.now()+30000};
    cache.set(key,entry);
    setTimeout(()=>{
      if(cache.get(key)===entry) cache.delete(key);
    },30000).unref();
  }
  return result;
}

function resultWithEstimate(text:string,draft:Awaited<ReturnType<typeof analyseWithProvider>>) {
  const project=liveProject(text,draft);
  return Response.json({...draft,estimation:estimation(project.pieces,{})},{headers:{"Cache-Control":"no-store"}});
}

async function infer(text:string,visitor:string) {
  const error = (message:string,status:number)=>Response.json({error:message},{status});
  try {
    return resultWithEstimate(text,await analyseWithProvider(text));
  }
  catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return error("Analysis timed out.", 504);
    if (e instanceof ProviderError) {
      if(process.env.NODE_ENV==="production") console.warn("Provider failure",{status:e.status,retryAfter:e.retryAfter});
      if (e.status === 429) {
        const delay=Number.isFinite(e.retryAfter) && e.retryAfter>0 ? Math.min(e.retryAfter,86400) : 30;
        try { return limited(await analysisLimit(visitor,Math.ceil(delay))); }
        catch { return limited({reason:"provider",seconds:Math.ceil(delay)}); }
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
