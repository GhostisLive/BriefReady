// Read-only checks against the configured public Data API. Never print keys or rows.
import assert from "node:assert/strict";
const origin=process.env.NEXT_PUBLIC_SUPABASE_URL;
const apikey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert.ok(origin && apikey && new URL(origin).protocol==="https:");
const settings=await fetch(new URL("/auth/v1/settings",origin),{headers:{apikey}});
assert.equal(settings.status,200);
const config=await settings.json();
assert.equal(config.mailer_autoconfirm,false,"Email confirmation must be enabled");
console.log("Email confirmation enabled.");
for(const table of ["profiles","requests","versions","deleted"]) {
  const response=await fetch(new URL("/rest/v1/briefready_"+table+"?select=owner&limit=0",origin),{headers:{apikey}});
  assert.ok([401,403].includes(response.status),table+" returned "+response.status);
  console.log(table+" refused anonymous SELECT ("+response.status+")");
}
