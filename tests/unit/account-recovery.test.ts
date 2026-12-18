import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "../../src/app/api/account/route";

const mail = vi.hoisted(()=>vi.fn());
vi.mock("nodemailer",()=>({createTransport:()=>({sendMail:mail})}));

it("deletes every revision of one owned project and rejects late autosaves",async()=>{
  vi.stubEnv("BRIEFREADY_TEST_DB","memory");
  const origin = "http://localhost";
  const url = origin+"/api/account";
  const headers = {origin,host:"localhost","content-type":"application/json",cookie:""};
  const send = (data:object)=>POST(new NextRequest(url,{headers,method:"POST",body:JSON.stringify(data)}));
  const name = "projectowner";
  const id = crypto.randomUUID();
  const other = crypto.randomUUID();
  const save = (id:string)=>send({action:"version",name,version:{id,revision:crypto.randomUUID(),
    project:{source:"Example",title:"Project",pieces:[]},draft:"Draft",status:"Manual draft"}});
  try {
    const registered = await send({action:"register",name,email:"owner@example.com",password:"original"});
    headers.cookie = registered.headers.get("set-cookie")!.split(";")[0];
    for (const key of [id,id,other]) expect((await save(key)).ok).toBe(true);
    expect((await send({action:"deleteProject",name:"someoneelse",id})).status).toBe(401);
    expect((await send({action:"deleteProject",name,id})).ok).toBe(true);
    expect((await save(id)).status).toBe(409);
    const result = await (await GET(new NextRequest(url+"?versions=1",{headers}))).json();
    expect(result.versions).toMatchObject([{id:other}]);
  } finally { vi.unstubAllEnvs(); }
},30000);

it("verifies email and consumes a reset code once, revoking the previous session",async()=>{
  vi.stubEnv("BRIEFREADY_TEST_DB","memory");
  vi.stubEnv("SMTP_URL","smtp://localhost");
  vi.stubEnv("MAIL_FROM","test@example.com");
  const origin = "http://localhost";
  const url = origin+"/api/account";
  const headers = {origin,host:"localhost","content-type":"application/json",cookie:""};
  const send = (data:object)=>POST(new NextRequest(url,{headers,method:"POST",body:JSON.stringify(data)}));
  const code = ()=>mail.mock.calls.at(-1)?.[0].text.split("\n").at(-1);
  const email = "pilot@example.com";
  const name = "pilot";
  try {
    const registered = await send({action:"register",name,email,password:"original"});
    headers.cookie = registered.headers.get("set-cookie")!.split(";")[0];
    await send({action:"send",purpose:"verify"});
    expect((await send({action:"verify",code:code()})).ok).toBe(true);
    expect((await (await GET(new NextRequest(url,{headers}))).json()).verified).toBe(true);
    await send({action:"send",purpose:"reset",email});
    const reset = {action:"reset",email,code:code(),password:"replacement"};
    expect((await send(reset)).ok).toBe(true);
    expect((await send(reset)).ok).toBe(false);
    expect((await (await GET(new NextRequest(url,{headers}))).json()).name).toBeNull();
    expect((await send({action:"login",name,password:"replacement"})).ok).toBe(true);
  } finally { vi.unstubAllEnvs(); }
},30000);

it("rejects foreign origins, unowned writes and replay of a signed-out session",async()=>{
  vi.stubEnv("BRIEFREADY_TEST_DB","memory");
  const origin="http://localhost",url=origin+"/api/account";
  const headers={origin,host:"localhost","content-type":"application/json",cookie:""};
  const send=(data:object,from=origin)=>POST(new NextRequest(url,{headers:{...headers,origin:from},method:"POST",body:JSON.stringify(data)}));
  try {
    const name="replaytest";
    const registration=await send({action:"register",name,password:"temporary-qa",email:"replay@example.com"});
    headers.cookie=registration.headers.get("set-cookie")!.split(";")[0];
    expect((await send({action:"logout"},"https://elsewhere.invalid")).status).toBe(403);
    expect((await send({action:"save",name:"someoneelse",body:"private"})).status).toBe(401);
    expect((await send({action:"save",name,body:"test"})).status).toBe(200);
    expect((await send({action:"logout"})).status).toBe(200);
    expect((await send({action:"save",name,body:"replay"})).status).toBe(401);
    expect((await (await GET(new NextRequest(url,{headers}))).json()).name).toBeNull();
  } finally {vi.unstubAllEnvs();}
});
