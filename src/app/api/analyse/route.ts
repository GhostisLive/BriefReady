import { analyse, IncompleteOutput, InvalidEvidence, InvalidJson, ProviderError } from "../../../lib/ai/groq";
import { sourceSchema } from "../../../lib/domain/brief";

// Per-instance budget; use a shared deployment limit when scaling beyond one instance.
let reset = 0, calls = 0, providerRetryAt = 0;

function providerLimit() {
  const seconds = Math.ceil((providerRetryAt - Date.now()) / 1000);
  if (seconds <= 0) return Response.json({error:"Provider limit reached. Try again later."}, {status:429});
  const error = `Provider limit reached. Retry in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`;
  return Response.json({error}, {status:429, headers:{"Retry-After":String(seconds)}});
}

const totals = new Map<number,{count:number; totalMs:number}>();

export async function POST(req: Request) {
  const start = performance.now();
  const response = await handleAnalysis(req);
  const status = response.status;
  const stats = totals.get(status) ?? {count:0,totalMs:0};
  stats.count++;
  stats.totalMs += performance.now()-start;
  totals.set(status,stats);
  if (process.env.NODE_ENV === "production")
    console.info("Analysis totals", {status,count:stats.count,meanMs:Math.round(stats.totalMs/stats.count)});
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
    text = sourceSchema.parse({ id:"request",kind:"request",text:JSON.parse(Buffer.concat(chunks).toString()).text }).text;
  } catch { return error("Use 1–10,000 characters.",400); }
  if (!process.env.GROQ_API_KEY) return error("Analysis is not configured.",503);
  if (Date.now() < providerRetryAt) return providerLimit();
  if (Date.now() >= reset) { reset = Date.now()+60000; calls = 0; }
  if (++calls > 12) {
    const seconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return Response.json({error:`Analysis limit reached. Retry in ${seconds} seconds.`},
      {status:429, headers:{"Retry-After":String(seconds)}});
  }
  try { return Response.json(await analyse(text), {headers:{"Cache-Control":"no-store"}}); }
  catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return error("Analysis timed out.", 504);
    if (e instanceof ProviderError) {
      if (e.status === 429) {
        if (Number.isFinite(e.retryAfter) && e.retryAfter > 0 && e.retryAfter <= 86400)
          providerRetryAt = Math.max(providerRetryAt, Date.now() + e.retryAfter * 1000);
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
