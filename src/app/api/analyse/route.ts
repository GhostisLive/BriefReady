import { analyse } from "../../../lib/ai/groq";
import { sourceSchema } from "../../../lib/domain/brief";

// Per-instance budget; use a shared deployment limit when scaling beyond one instance.
let reset = 0, calls = 0;
export async function POST(req: Request) {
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
  if (Date.now() >= reset) { reset = Date.now()+60000; calls = 0; }
  if (++calls > 12) return error("Analysis limit reached. Retry in a minute.",429);
  try { return Response.json(await analyse(text), {headers:{"Cache-Control":"no-store"}}); }
  catch (e) { return error(e instanceof Error && e.name === "TimeoutError" ? "Analysis timed out." : "Could not validate a provider response.", e instanceof Error && e.name === "TimeoutError" ? 504 : 502); }
}
