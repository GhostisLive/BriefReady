// Run against the local production server with a dedicated confirmed test account.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {request} from "@playwright/test";

const email=process.env.BRIEFREADY_TEST_EMAIL;
const password=process.env.BRIEFREADY_TEST_PASSWORD;
if(!email || !password) throw Error("Missing BRIEFREADY_TEST_EMAIL or BRIEFREADY_TEST_PASSWORD");
const origin="http://127.0.0.1:3200";
const id=randomUUID();
const sessions=[];
async function login() {
  const api=await request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const post=data=>api.post("/api/account",{data});
  const response=await post({action:"login",name:email,password});
  assert.equal(response.status(),200,"Cloud sign-in failed");
  const {name}=await response.json();
  assert.ok(name);
  const session={
    write:data=>post({...data,name}),
    async history(){
      const response=await api.get("/api/account?versions=1");
      assert.equal(response.status(),200);
      return (await response.json()).versions.filter(v=>v.id===id);
    },
    async close(){try{await post({action:"logout"});}finally{await api.dispose();}}
  };
  sessions.push(session);
  return session;
}
try {
  const first=await login();
  const version={id,revision:randomUUID(),created:Date.now(),archived:false,stale:false,
    project:{title:"Temporary persistence test",source:"Synthetic request",pieces:[],overview:"",demo:false},
    draft:"Initial scope",manual:"Initial scope",status:"Manual draft"};
  assert.equal((await first.history()).length,0);
  try {
    const save=version=>first.write({action:"version",version});
    for(const snapshot of [version,version,{...version,revision:randomUUID(),created:Date.now(),draft:"Updated scope",manual:"Updated scope"}])
      assert.equal((await save(snapshot)).status(),200);
    const second=await login();
    const rows=await second.history();
    assert.deepEqual(rows.map(v=>v.draft),["Updated scope","Initial scope"]);
    assert.equal((await second.write({action:"deleteProject",id})).status(),200);
    assert.equal((await save(version)).status(),409);
    assert.equal((await first.history()).length,0);
    console.log("Cloud history passed across two sign-ins, including duplicate and stale saves.");
  } finally {
    if((await first.history()).length) assert.equal((await first.write({action:"deleteProject",id})).status(),200);
  }
} finally {
  await Promise.all(sessions.map(session=>session.close()));
}
