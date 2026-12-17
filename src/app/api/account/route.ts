import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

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
  const name = owner(req);
  if (!name) return json({name:null,items:[]});
  const before = Number(req.nextUrl.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before)) return error("Invalid page.");
  const items = database().prepare("SELECT id,body,created FROM requests WHERE owner=? AND id<? ORDER BY id DESC LIMIT 21").all(name,before);
  return json({name,items:items.slice(0,20),more:items.length>20});
}

const credentials = z.object({
  name:z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{3,32}$/),
  password:z.string().min(4).max(128),
});
const command = z.union([
  credentials.extend({action:z.literal("register"),email:z.string().trim().max(254).toLowerCase().pipe(z.email())}),
  credentials.extend({action:z.literal("login")}),
  z.object({action:z.literal("logout")}),
  z.object({action:z.literal("save"),name:z.string(),body:z.string().max(10000).refine(s=>!!s.trim())}),
  z.object({action:z.literal("delete"),name:z.string(),id:z.int().positive()}),
]);

let active = 0;
let attempts = 0;
let resetAt = 0;
export async function POST(req:NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get("host") ||
      req.headers.get("content-type") !== "application/json") return error("Invalid request.",403);
  if (Number(req.headers.get("content-length"))>65000) return error("Request too large.",413);
  const parsed = command.safeParse(await req.json().catch(()=>null));
  if (!parsed.success) return error("Check your email, username, password or request length.");
  const data = parsed.data;
  const db = database();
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
    } else if (!existing || !timingSafeEqual(existing.hash as Uint8Array,hash)) {
      return error("Incorrect username or password.",401);
    }
    const secret = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires<=? OR token=?").run(Date.now(),token(req));
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(digest(secret),data.name,Date.now()+lifetime*1000);
    const response = json({name:data.name});
    response.cookies.set(cookie,secret,{httpOnly:true,sameSite:"lax",secure:origin.startsWith("https:"),path:"/",maxAge:lifetime});
    return response;
  } finally { active--; }
}
