import {beforeEach,expect,it,vi} from "vitest";
import {cloudAccount} from "../../src/lib/server/supabase-account";

const auth=vi.hoisted(()=>({
  exchangeCodeForSession:vi.fn(), updateUser:vi.fn(), signOut:vi.fn(),
  verifyOtp:vi.fn(), resetPasswordForEmail:vi.fn(),getUser:vi.fn()
}));
vi.mock("next/headers",()=>({cookies:async()=>({})}));
vi.mock("../../src/utils/supabase/server",()=>({createClient:()=>({auth})}));
beforeEach(()=>vi.resetAllMocks());

const link={action:"recoverLink",code:"test-code",password:"synthetic-only"} as const;
it("rejects an expired link without changing credentials",async()=>{
  auth.exchangeCodeForSession.mockResolvedValue({data:{session:null},error:{}});
  expect((await cloudAccount(link)).status).toBe(400);
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it("rejects sign-in links and clears the resulting session",async()=>{
  auth.exchangeCodeForSession.mockResolvedValue({data:{session:{},redirectType:null},error:null});
  expect((await cloudAccount(link)).status).toBe(400);
  expect(auth.signOut).toHaveBeenCalledWith({scope:"local"});
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it.each([true,false])("ends the recovery session even when password update fails (%s)",async(fails)=>{
  auth.exchangeCodeForSession.mockResolvedValue({data:{session:{},redirectType:"recovery"},error:null});
  auth.updateUser.mockResolvedValue({error:fails?{}:null});
  expect((await cloudAccount(link)).status).toBe(fails?400:200);
  expect(auth.updateUser).toHaveBeenCalledWith({password:link.password});
  expect(auth.signOut).toHaveBeenCalledWith({scope:"global"});
});
it("sends the configured trusted redirect and hides unknown accounts",async()=>{
  vi.stubEnv("BRIEFREADY_SITE_URL","https://app.example.org");
  try {
    auth.resetPasswordForEmail.mockResolvedValue({error:{status:400}});
    const result=await cloudAccount({action:"send",purpose:"reset",email:"nobody@example.org"});
    expect(await result.json()).toEqual({ok:true});
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("nobody@example.org",{redirectTo:"https://app.example.org/auth/recover"});
  } finally {vi.unstubAllEnvs();}
});
it("blocks an invalid recovery code and unauthenticated project deletion",async()=>{
  auth.verifyOtp.mockResolvedValue({error:{}});
  expect((await cloudAccount({...link,action:"reset",email:"qa@example.org"})).status).toBe(400);
  expect(auth.updateUser).not.toHaveBeenCalled();
  auth.getUser.mockResolvedValue({data:{user:null},error:{}});
  expect((await cloudAccount({action:"deleteProject",id:crypto.randomUUID(),name:"qa"})).status).toBe(401);
});
