import { cloudEnabled } from "../../../utils/supabase/server";
import { cloudAccount } from "../../../lib/server/supabase-account";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createTransport } from "nodemailer";

let connection: DatabaseSync;
function database() {
  if (connection) return connection;
  mkdirSync(".briefready", {recursive:true,mode:0o700});
  const db = new DatabaseSync(process.env.BRIEFREADY_TEST_DB==="memory" ? ":memory:" : ".briefready/history.sqlite");
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt TEXT, hash BLOB);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, owner TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, body TEXT, created INTEGER);
    CREATE INDEX IF NOT EXISTS by_owner ON requests(owner,id);
    CREATE TABLE IF NOT EXISTS versions(owner TEXT, project TEXT, revision TEXT, body TEXT, created INTEGER, PRIMARY KEY(owner,revision));
    CREATE TABLE IF NOT EXISTS deleted_projects(owner TEXT, project TEXT, PRIMARY KEY(owner,project));
    CREATE TABLE IF NOT EXISTS codes(owner TEXT, purpose TEXT, hash TEXT, expires INTEGER, PRIMARY KEY(owner,purpose));
    CREATE TABLE IF NOT EXISTS verified(owner TEXT PRIMARY KEY);
  `);
  // Existing accounts can still sign in without an email address.
  if (!db.prepare("PRAGMA table_info(users)").all().some(column => column.name === "email")) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email COLLATE NOCASE)");
  connection = db;
  return db;
}

const cookie = "briefready_session";
const lifetime = 7 * 86400;
const digest = (value:string)=>createHash("sha256").update(value).digest("hex");
const json = (data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const error = (message:string,status=400)=>json({error:message},status);
function token(req:NextRequest) {
  return digest(req.cookies.get(cookie)?.value ?? "");
}
function owner(req:NextRequest) {
  const row = database().prepare("SELECT owner FROM sessions WHERE token=? AND expires>?").get(token(req),Date.now());
  return row?.owner as string | undefined;
}

export function GET(req:NextRequest) {
  if(cloudEnabled()) return cloudAccount(undefined,req.nextUrl.searchParams);
  const name = owner(req);
  if (!name) return json({name:null,items:[]});
  const before = Number(req.nextUrl.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before)) return error("Invalid page.");
  const db = database();
  if (req.nextUrl.searchParams.has("versions")) {
    const rows = db.prepare("SELECT body FROM versions WHERE owner=? ORDER BY rowid DESC").all(name);
    return json({name,versions:rows.map(row=>JSON.parse(String(row.body)))});
  }
  const all = req.nextUrl.searchParams.has("all");
  const items = db.prepare("SELECT id,body,created FROM requests WHERE owner=? AND id<? ORDER BY id DESC LIMIT ?").all(name,before,all ? -1 : 21);
  const user = db.prepare("SELECT email FROM users WHERE name=?").get(name);
  return json({name,items:all ? items : items.slice(0,20),more:!all && items.length>20,email:user?.email,verified:!!db.prepare("SELECT 1 FROM verified WHERE owner=?").get(name)});
}

const credentials = z.object({
  name:z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{3,32}$/),
  password:z.string().min(4).max(128),
});
const command = z.union([
  credentials.extend({action:z.literal("remove")}),
  z.object({action:z.literal("send"),purpose:z.enum(["reset","verify"]),email:z.email().optional()}),
  z.object({action:z.literal("verify"),code:z.string()}),
  z.object({action:z.literal("reset"),email:z.email(),code:z.string(),password:z.string().min(8).max(128)}),
  z.object({action:z.literal("version"),name:z.string(),version:z.object({
    id:z.uuid(),revision:z.uuid(),project:z.object({source:z.string().max(10000),title:z.string(),pieces:z.array(z.object({key:z.string()} ).passthrough())}).passthrough(),
    draft:z.string(),status:z.string()
  }).passthrough()}),
  credentials.extend({action:z.literal("register"),email:z.string().trim().max(254).toLowerCase().pipe(z.email())}),
  credentials.extend({action:z.literal("login")}),
  z.object({action:z.literal("logout")}),
  z.object({action:z.literal("save"),name:z.string(),body:z.string().max(10000).refine(s=>!!s.trim())}),
  z.object({action:z.literal("delete"),name:z.string(),id:z.int().positive()}),
  z.object({action:z.literal("deleteProject"),name:z.string(),id:z.uuid()}),
]);

export type AccountCommand = z.infer<typeof command>;
let active = 0;
let attempts = 0;
let resetAt = 0;
export async function POST(req:NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get("host") ||
      req.headers.get("content-type") !== "application/json") return error("Invalid request.",403);
  if (Number(req.headers.get("content-length"))>1000000) return error("Request too large.",413);
  const body=await req.json().catch(()=>null);
  if(cloudEnabled() && body?.action==="recoverLink") {
    const link=z.object({action:z.literal("recoverLink"),code:z.string().trim().min(1).max(1024),password:z.string().min(8).max(128)}).safeParse(body);
    return link.success ? cloudAccount(link.data) : error("Check the link and use at least eight characters.");
  }
  const parsed = cloudEnabled() && body?.action==="login"
    ? credentials.extend({action:z.literal("login"),name:z.email()}).safeParse(body)
    : command.safeParse(body);
  if (!parsed.success) return error("Check your email, username, password or request length.");
  const data = parsed.data;
  if(cloudEnabled()) return cloudAccount(data);
  const db = database();
  if (data.action==="deleteProject") {
    if (owner(req)!==data.name) return error("Sign in again to delete this project.",401);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT OR IGNORE INTO deleted_projects VALUES(?,?)").run(data.name,data.id);
      db.prepare("DELETE FROM versions WHERE owner=? AND project=?").run(data.name,data.id);
      db.exec("COMMIT");
    } catch (err) { db.exec("ROLLBACK"); throw err; }
    return json({ok:true});
  }
  if (data.action==="version") {
    if (owner(req)!==data.name) return error("Sign in again to save.",401);
    const v = data.version;
    // A stale tab can still have an autosave queued after deletion.
    const inserted = db.prepare(`INSERT OR IGNORE INTO versions
      SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM deleted_projects WHERE owner=? AND project=?)`)
      .run(data.name,v.id,v.revision,JSON.stringify(v),Date.now(),data.name,v.id);
    if (!inserted.changes && db.prepare("SELECT 1 FROM deleted_projects WHERE owner=? AND project=?").get(data.name,v.id))
      return error("Project deleted. Refresh to update My Projects.",409);
    return json({ok:true});
  }
  if (data.action==="logout") {
    db.prepare("DELETE FROM sessions WHERE token=?").run(token(req));
    const response = json({ok:true});
    response.cookies.delete(cookie);
    return response;
  }
  if (data.action==="save" || data.action==="delete") {
    const name = owner(req);
    if (!name || data.name!==name) return error("Account changed. Sign in again.",401);
    if (data.action==="delete") {
      db.prepare("DELETE FROM requests WHERE owner=? AND id=?").run(name,data.id);
    } else {
      db.prepare("INSERT INTO requests(owner,body,created) VALUES(?,?,?)").run(name,data.body,Date.now());
    }
    return json({ok:true});
  }

  if (Date.now()>resetAt) { attempts=0; resetAt=Date.now()+60000; }
  if (active>=2 || ++attempts>30) return error("Please wait a minute and try again.",429);
  if (data.action==="send" || data.action==="verify" || data.action==="reset") {
    const purpose = data.action==="send" ? data.purpose : data.action;
    const session = owner(req);
    if (purpose==="verify" && !session) return error("Sign in again.",401);
    const user = purpose==="verify"
      ? db.prepare("SELECT name,email FROM users WHERE name=?").get(session!)
      : db.prepare("SELECT name,email FROM users WHERE email=? COLLATE NOCASE").get("email" in data ? data.email ?? "" : "");
    const name = String(user?.name);
    if (data.action==="send") {
      if (!process.env.SMTP_URL || !process.env.MAIL_FROM) return error("Email delivery needs SMTP_URL and MAIL_FROM on the server.",503);
      if (!user?.email) return purpose==="verify" ? error("No email address on this account.") : json({ok:true});
      const code = randomBytes(12).toString("hex");
      db.prepare("INSERT OR REPLACE INTO codes VALUES(?,?,?,?)").run(name,purpose,digest(code),Date.now()+900000);
      try {
        await createTransport(process.env.SMTP_URL).sendMail({from:process.env.MAIL_FROM,to:String(user.email),
          subject:purpose==="verify" ? "Verify your BriefReady email" : "Reset your BriefReady password",
          text:"Your BriefReady "+purpose+" code expires in 15 minutes.\n\n"+code});
      } catch { return error("Email delivery failed. Please retry.",503); }
      return json({ok:true});
    }
    const consume = () => db.prepare("DELETE FROM codes WHERE owner=? AND purpose=? AND hash=? AND expires>?").run(name,purpose,digest(data.code.trim()),Date.now()).changes;
    if (!user || !db.prepare("SELECT 1 FROM codes WHERE owner=? AND purpose=? AND hash=? AND expires>?").get(name,purpose,digest(data.code.trim()),Date.now())) return error("Invalid or expired code.");
    if (data.action==="verify") {
      if (!consume()) return error("Code expired.");
      db.prepare("INSERT OR IGNORE INTO verified VALUES(?)").run(name);
    } else {
      const salt = randomBytes(16).toString("hex");
      active++;
      try {
        const hash = await new Promise<Buffer>((resolve,reject)=>scrypt(data.password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024},(err,key)=>err?reject(err):resolve(key)));
        if (!consume()) return error("Code expired.");
        db.prepare("UPDATE users SET salt=?,hash=? WHERE name=?").run(salt,hash,name);
        db.prepare("DELETE FROM sessions WHERE owner=?").run(name);
      } finally { active--; }
    }
    return json({ok:true});
  }
  const existing = db.prepare("SELECT salt,hash FROM users WHERE name=?").get(data.name);
  const salt = existing ? String(existing.salt) : randomBytes(16).toString("hex");
  active++;
  try {
    const hash = await new Promise<Buffer>((resolve,reject)=>
      scrypt(data.password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024},
        (err,key)=>err ? reject(err) : resolve(key)));
    if (data.action==="register") {
      const result = db.prepare("INSERT OR IGNORE INTO users(name,salt,hash,email) VALUES(?,?,?,?)").run(data.name,salt,hash,data.email);
      if (!result.changes) return error("That username or email is already in use.",409);
    } else if (!existing || !timingSafeEqual(existing.hash as Uint8Array,hash) ||
        !db.prepare("SELECT 1 FROM users WHERE name=? AND salt=?").get(data.name,salt)) {
      return error("Incorrect username or password.",401);
    }
    if (data.action==="remove") {
      if (owner(req)!==data.name) return error("Sign in again.",401);
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const table of ["codes","verified","sessions","requests","versions","deleted_projects"]) db.prepare("DELETE FROM "+table+" WHERE owner=?").run(data.name);
        db.prepare("DELETE FROM users WHERE name=?").run(data.name);
        db.exec("COMMIT");
      } catch (err) { db.exec("ROLLBACK"); throw err; }
      const response = json({ok:true});
      response.cookies.delete(cookie);
      return response;
    }
    const secret = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires<=? OR token=?").run(Date.now(),token(req));
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(digest(secret),data.name,Date.now()+lifetime*1000);
    const response = json({name:data.name});
    response.cookies.set(cookie,secret,{httpOnly:true,sameSite:"lax",secure:origin.startsWith("https:"),path:"/",maxAge:lifetime});
    return response;
  } finally { active--; }
}
