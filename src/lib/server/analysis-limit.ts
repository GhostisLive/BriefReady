import { createHash, randomUUID } from "node:crypto";

export const sessionCookie="briefready_analysis";
export function sessionId(request:Request) {
  const id=request.headers.get("cookie")?.match(/(?:^|;\s*)briefready_analysis=([a-f0-9-]{36})(?:;|$)/)?.[1];
  return id ?? randomUUID();
}

export function digest(value:string) {
  return createHash("sha256").update(value).digest("hex");
}

type Limit={seconds:number;reason?:"provider"|"session"|"global"};
let cooldownUntil=0;
let calls:{visitor:string;expires:number}[]=[];

function localLimit(visitor:string,now:number):Limit {
  calls=calls.filter(call=>call.expires>now);
  const own=calls.filter(call=>call.visitor===visitor);
  if(own.length>=4) return {seconds:Math.ceil((own[0].expires-now)/1000),reason:"session"};
  if(calls.length>=12) return {seconds:Math.ceil((calls[0].expires-now)/1000),reason:"global"};
  calls.push({visitor,expires:now+60000});
  return {seconds:0};
}

export async function analysisLimit(visitor:string,cooldown=0):Promise<Limit> {
  const now=Date.now();
  if(cooldown) cooldownUntil=Math.max(cooldownUntil,now+cooldown*1000);
  const remaining=Math.ceil((cooldownUntil-now)/1000);
  const isolated=process.env.NODE_ENV==="test" || process.env.BRIEFREADY_TEST_DB==="memory";
  const secret=isolated ? undefined : process.env.BRIEFREADY_LIMIT_SECRET;
  if(remaining>0 && (!cooldown || !secret)) return {reason:"provider",seconds:remaining};
  if(!secret) {
    if(!isolated && process.env.NEXT_PUBLIC_BRIEFREADY_SUPABASE==="1") throw Error("Missing limit configuration");
    return localLimit(visitor,now);
  }
  const url=new URL("/rest/v1/rpc/briefready_analysis_limit",process.env.NEXT_PUBLIC_SUPABASE_URL);
  const response=await fetch(url,{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3000),
    headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,"Content-Type":"application/json"},
    body:JSON.stringify({secret,visitor,cooldown})
  });
  if(!response.ok) throw Error("Shared limit unavailable");
  const result:Limit=await response.json();
  if(!Number.isSafeInteger(result?.seconds) || result.seconds<0) throw Error("Invalid limit response");
  return result;
}

export function limited({reason,seconds}:Limit) {
  const label=reason==="provider"?"Provider":reason==="session"?"Session analysis":"Shared analysis";
  return Response.json({error:`${label} limit reached. Retry in ${seconds} ${seconds===1?"second":"seconds"}.`},
    {status:429,headers:{"Retry-After":String(seconds),"Cache-Control":"private, no-store"}});
}
