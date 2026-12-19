import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/analyse/route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([
  [401, 503, "configuration"],

  [503, 503, "unavailable"],
  [0, 503, "connect"],
  [200, 502, "verify"],
] as const)("reports provider failure %i safely", async (status, expected, message) => {
  vi.stubEnv("GROQ_API_KEY", "test");
  const fetch = vi.fn(async () => {
    if (!status) throw new TypeError("fetch failed");
    return Response.json({choices:[], error:"private"}, {status});
  });
  vi.stubGlobal("fetch", fetch);
  const response = await POST(new Request("http://localhost/api/analyse", {
    method:"POST", body:JSON.stringify({text:"Build a website."}),
  }));
  expect(response.status).toBe(expected);
  const body = await response.text();
  expect(body).toContain(message);
  expect(body).not.toContain("private");
  expect(fetch).toHaveBeenCalledTimes(status === 200 ? 2 : 1);
});

it("respects Groq's retry delay without sending another request", async () => {
  vi.resetModules();
  const {POST} = await import("../../src/app/api/analyse/route");
  vi.useFakeTimers();
  vi.stubEnv("GROQ_API_KEY", "test");
  const fetch = vi.fn(async () => new Response(null, {status:429, headers:{"Retry-After":"12"}}));
  vi.stubGlobal("fetch", fetch);
  const submit = () => POST(new Request("http://localhost/api/analyse", {
    method:"POST", body:JSON.stringify({text:"Build a website."}),
  }));
  try {
    expect((await submit()).headers.get("Retry-After")).toBe("12");
    vi.advanceTimersByTime(5000);
    expect(await (await submit()).text()).toContain("7 seconds");
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(7000);
    fetch.mockResolvedValueOnce(new Response(null, {status:503}));
    expect((await submit()).status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

const request = (body = '{"text":"Add a map."}') => new Request("http://localhost/api/analyse", {method:"POST",body});

it("rejects invalid bodies before inference",async()=>{
  const fetch = vi.fn();
  vi.stubGlobal("fetch",fetch);
  for(const body of ["{","null","[]",'{"text":123}','{"text":["hi"]}','{"text":" "}',JSON.stringify({text:"x".repeat(10001)})])
    expect((await POST(request(body))).status).toBe(400);
  expect((await POST(request("x".repeat(64001)))).status).toBe(413);
  vi.stubEnv("GROQ_API_KEY","");
  expect((await POST(request())).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});

it("reuses the deadline for malformed JSON and returns validated evidence",async()=>{
  vi.stubEnv("GROQ_API_KEY","test");
  const quote = "Add a map.";
  const content = JSON.stringify({findings:[{category:"deliverable",status:"confirmed",quote,question:"",topic:"Map",conflict:false,fork:null}]});
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response("{"))
    .mockResolvedValueOnce(Response.json({choices:[{message:{content}}]}));
  vi.stubGlobal("fetch",fetch);
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect((await response.json()).findings[0].evidence).toEqual([{quote,start:0,end:quote.length,sourceId:"request"}]);
  expect(fetch.mock.calls[0][1]?.signal).toBe(fetch.mock.calls[1][1]?.signal);
});

it("limits concurrent submissions and never retries timeouts",async()=>{
  vi.stubEnv("GROQ_API_KEY","test");
  const fetch = vi.fn().mockRejectedValue(new DOMException("expired","TimeoutError"));
  vi.stubGlobal("fetch",fetch);
  vi.resetModules();
  const {POST:submit} = await import("../../src/app/api/analyse/route");
  const responses = await Promise.all(Array.from({length:13},(_,i)=>submit(request(JSON.stringify({text:"Request "+i})))));
  expect(responses.filter(r=>r.status===504)).toHaveLength(12);
  expect(responses.find(r=>r.status===429)?.headers.get("Retry-After")).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(12);
});

it("verifies the clinic request after a retry for invented sentence punctuation",async()=>{
  vi.stubEnv("GROQ_API_KEY","test");
  const text="We need a modern website for our dental clinic ASAP. Patients should be able to book appointments. Include online payments if possible. Our receptionist will provide photos. We want to launch next Friday, but the payment feature can come later.";
  const clauses=text.split(/(?<=\.) |, /);
  let attempt=0;
  const fetch=vi.fn(async()=>{
    attempt++;
    const findings=clauses.map((quote,i)=>({
      quote:i===4 && attempt===1 ? quote+"." : quote,topic:i===2?"":"Detail",
      status:"confirmed",category:"deliverable",conflict:false,question:"",fork:null,
    }));
    return Response.json({choices:[{message:{content:JSON.stringify({findings})}}]});
  });
  vi.stubGlobal("fetch",fetch);
  const response=await POST(request(JSON.stringify({text})));
  expect(response.status).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(2);
  const draft=await response.json();
  expect(draft.findings).toHaveLength(11);
  for(const f of draft.findings) for(const e of f.evidence) expect(text.slice(e.start,e.end)).toBe(e.quote);
  expect(draft.findings.filter((f:{status:string})=>f.status==="confirmed")).toHaveLength(4);
});

it("reports persistent evidence failures without exposing provider wording",async()=>{
  vi.stubEnv("GROQ_API_KEY","test");
  const content=JSON.stringify({findings:[{quote:"private",topic:"Map",status:"confirmed",category:"deliverable",question:"",fork:null,conflict:false}]});
  vi.stubGlobal("fetch",async()=>Response.json({choices:[{message:{content}}]}));
  const response=await POST(request());
  expect(response.status).toBe(502);
  const body=await response.text();
  expect(body).toContain("quote");
  expect(body).not.toContain("private");
});

it.each(["malformed","truncated","schema echo","bad envelope"])("fails safely after two %s generations",async kind=>{
  vi.resetModules();
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  vi.stubEnv("GROQ_API_KEY","test");
  const fetch=vi.fn(async()=>kind==="bad envelope"?new Response("{private"):Response.json({choices:[{
    finish_reason:kind==="truncated"?"length":"stop",
    message:{content:kind==="schema echo"?'{"type":"object","properties":{}}':'{"private":'},
  }]}));
  vi.stubGlobal("fetch",fetch);
  const response=await submit(request());
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("private");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each(["", "bad date", "date"])("applies a cooldown for Retry-After %s",async value=>{
  vi.resetModules();
  vi.stubEnv("GROQ_API_KEY","test");
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetch=vi.fn(async()=>new Response(null,{status:429,headers:{"Retry-After":value==="date"?"Thu, 01 Jan 2026 00:01:00 GMT":value}}));
    vi.stubGlobal("fetch",fetch);
    expect((await submit(request())).headers.get("Retry-After")).toBe(value==="date"?"60":"30");
    expect((await submit(request())).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});

it("shares concurrent repeats, releases failed work and rejects broken UTF-8",async()=>{
  vi.resetModules();
  vi.stubEnv("GROQ_API_KEY","test");
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  const fetch=vi.fn(async()=>new Response(null,{status:503}));
  vi.stubGlobal("fetch",fetch);
  const responses=await Promise.all([submit(browserRequest()),submit(browserRequest())]);
  expect(await responses[0].text()).toBe(await responses[1].text());
  expect(fetch).toHaveBeenCalledTimes(1);
  expect((await submit(browserRequest())).headers.get("Server-Timing")).toMatch(/analysis;dur=/);
  expect(fetch).toHaveBeenCalledTimes(2);
  const bytes=new TextEncoder().encode('{"text":"x"}');
  bytes[9]=255;
  expect((await submit(new Request("http://localhost",{method:"POST",body:bytes}))).status).toBe(400);
});

it("returns machine-readable requirement blockers for a structured request",async()=>{
  vi.resetModules();
  vi.stubEnv("GROQ_API_KEY","test");
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  const result=await submit(request(JSON.stringify({text:"Add the team directory. Deliver soon."})));
  const {estimation,findings}=await result.json();
  expect(estimation).toMatchObject({ready:false,blockerCount:1});
  expect(estimation.blockers[0]).toMatchObject({category:"timing",requirementId:findings.find((f:{category:string})=>f.category==="timing").id});
  expect(estimation.blockers[0].reason).toMatch(/schedule/);
});

function browserRequest(id="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",text="Add a map.") {
  const req=request(JSON.stringify({text}));
  req.headers.set("Cookie","briefready_analysis="+id);
  return req;
}

it("reserves capacity for other browsers and keeps local analysis available during limits",async()=>{
  vi.resetModules();
  vi.stubEnv("GROQ_API_KEY","test");
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  const fetch=vi.fn(async()=>new Response(null,{status:503}));
  vi.stubGlobal("fetch",fetch);
  for(let i=0;i<4;i++) expect((await submit(browserRequest())).status).toBe(503);
  const blocked=await submit(browserRequest());
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect((await submit(browserRequest(crypto.randomUUID()))).status).toBe(503);
  const local=await submit(browserRequest(undefined,"• Please embed a map\n• List opening hours\n• Leave out payments"));
  expect(local.status).toBe(200);
  expect((await local.json()).findings.map((f:{category:string})=>f.category)).toEqual(["deliverable","deliverable","constraint"]);
  expect(fetch).toHaveBeenCalledTimes(5);
});

it("reuses successful drafts only within one session for 30 seconds",async()=>{
  vi.resetModules();
  vi.stubEnv("GROQ_API_KEY","test");
  const {POST:submit}=await import("../../src/app/api/analyse/route");
  const content=JSON.stringify({findings:[{category:"deliverable",status:"confirmed",quote:"Add a map.",question:"",topic:"Map",conflict:false,fork:null}]});
  const fetch=vi.fn(async()=>Response.json({choices:[{message:{content}}]}));
  vi.stubGlobal("fetch",fetch);
  vi.useFakeTimers();
  try {
    expect((await submit(browserRequest())).status).toBe(200);
    expect((await submit(browserRequest())).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
    await submit(browserRequest(crypto.randomUUID()));
    expect(fetch).toHaveBeenCalledTimes(4);
    vi.advanceTimersByTime(31000);
    await submit(browserRequest());
    expect(fetch).toHaveBeenCalledTimes(6);
    fetch.mockRejectedValueOnce(new DOMException("expired","TimeoutError"));
    const timeout=await submit(browserRequest(crypto.randomUUID()));
    expect(timeout.status).toBe(504);
    fetch.mockResolvedValueOnce(Response.json({choices:[{message:{content}}]}))
      .mockRejectedValueOnce(new DOMException("expired","TimeoutError"));
    const recovered=await submit(browserRequest(crypto.randomUUID()));
    expect((await recovered.json()).findings[0].status).toBe("unclear");
  } finally { vi.useRealTimers(); }
});
