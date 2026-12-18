import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient as adminClient } from "@supabase/supabase-js";
import { createClient } from "../../utils/supabase/server";
import type { AccountCommand } from "../../app/api/account/route";

function json(data:object,status=200) {
  return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
}
const fail=(error:string,status=400)=>json({error},status);
const unavailable=()=>fail("Cloud history is unavailable. Please retry.",503);

export async function cloudAccount(cmd?:AccountCommand,params=new URLSearchParams()) {
  const db=createClient(await cookies());
  const auth=db.auth;
  if (cmd?.action==="logout") {
    return (await auth.signOut({scope:"local"})).error ? fail("Sign out failed.") : json({ok:true});
  }
  if (cmd?.action==="register") {
    if(cmd.password.length<8) return fail("Use at least 8 characters.");
    const {error,data}=await auth.signUp({email:cmd.email,password:cmd.password,options:{data:{username:cmd.name}}});
    if(error) return fail("Registration failed. Check your details or try later.");
    if(data.session) await auth.signOut({scope:"local"});
    return json({confirmation:true});
  }
  if(cmd?.action==="send" && cmd.purpose==="reset" && cmd.email) {
    const {error}=await auth.resetPasswordForEmail(cmd.email);
    return error ? fail("Unable to request a code. Try again later.") : json({ok:true});
  }
  if(cmd?.action==="reset") {
    const {error}=await auth.verifyOtp({email:cmd.email,token:cmd.code.trim(),type:"recovery"});
    if(error) return fail("Invalid or expired reset code.");
    const changed=await auth.updateUser({password:cmd.password});
    await auth.signOut();
    return changed.error ? fail("Password update failed. Request another code.") : json({ok:true});
  }
  const login=cmd?.action==="login";
  const {data:{user},error}=login
    ? await auth.signInWithPassword({email:cmd.name,password:cmd.password})
    : await auth.getUser();
  if(error || !user) return cmd ? fail("Check your email, confirmation and password.",401) : json({name:null,items:[]});

  const profiles=db.from("briefready_profiles");
  const profile=await profiles.select("username").eq("owner",user.id).maybeSingle();
  if(profile.error) return unavailable();
  let name=profile.data?.username;
  if(!name && login) {
    const created=await profiles.insert({username:user.user_metadata.username}).select("username").single();
    if(created.error?.code==="23505") {
      const fallback=await profiles.insert({username:user.id.replaceAll("-","")}).select("username").single();
      if(fallback.error) return unavailable();
      name=fallback.data.username;
    } else if(created.error) {
      await auth.signOut({scope:"local"});
      return fail("Could not create your profile. The username may already be taken.");
    }
    else name=created.data.username;
  }
  if(!name) return fail("Sign in again.",401);
  if(login) return json({name});
  if(!cmd) {
    const versions=params.has("versions");
    const all=versions || params.has("all");
    let before=Number(params.get("before") ?? Number.MAX_SAFE_INTEGER);
    if(!Number.isSafeInteger(before)) return fail("Invalid page.");
    const rows=[];
    const size=all ? 100 : 21;
    do {
      const {data,error}=await db.from(versions?"briefready_versions":"briefready_requests")
        .select("*")
        .eq("owner",user.id).lt("id",before).order("id",{ascending:false}).limit(size);
      if(error) return unavailable();
      rows.push(...data.map(({id,body,created})=>({id,body,created})));
      if(data.length<size) break;
      before=data[data.length-1].id;
    } while(all);
    if(versions) return json({name,versions:rows.map(row=>row.body)});
    return json({name,items:all?rows:rows.slice(0,20),more:!all && rows.length>20,email:user.email,verified:!!user.email_confirmed_at});
  }
  if(!("name" in cmd) || cmd.name!==name) return fail("Account changed. Sign in again.",401);
  if(cmd.action==="remove") {
    const key=process.env.SUPABASE_SECRET_KEY;
    if(!key || !user.email) return fail("Account deletion is unavailable. Contact support.",503);
    const admin=adminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const check=await auth.signInWithPassword({email:user.email,password:cmd.password});
    if(check.data.user?.id!==user.id) return fail("Check your password.");
    if((await admin.auth.admin.deleteUser(user.id)).error) return fail("Deletion failed.");
    await auth.signOut({scope:"local"});
    return json({ok:true});
  }
  if(cmd.action==="version" || cmd.action==="deleteProject") {
    const {data,error}=await db.rpc("briefready_write",cmd.action==="version"
      ? {project_id:cmd.version.id,snapshot:cmd.version} : {project_id:cmd.id,snapshot:null});
    if(error) return unavailable();
    return data ? json({ok:true}) : fail("Project deleted. Refresh My Projects.",409);
  }
  if(cmd.action==="save" || cmd.action==="delete") {
    const requests=db.from("briefready_requests");
    const result=cmd.action==="save" ? await requests.insert({body:cmd.body}) : await requests.delete().eq("id",cmd.id);
    return result.error ? unavailable() : json({ok:true});
  }
  return fail("Unsupported action.");
}
