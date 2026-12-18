"use client";

import { useState } from "react";
import { accountAction } from "../../../features/review/Account";

export default function ResetForm({code}:{code:string}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [done,setDone]=useState(false);
  if(done) return <p role="status">Password changed. Sign in again with your new password.</p>;
  return <form onSubmit={async event=>{
    event.preventDefault();
    if(busy) return;
    const fields=new FormData(event.currentTarget);
    const password=fields.get("password");
    if(password!==fields.get("repeat")) return setMessage("Passwords must match.");
    setBusy(true);
    setMessage("");
    try {
      await accountAction({action:"recoverLink",code,password});
      window.history.replaceState(null,"","/auth/recover");
      setDone(true);
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Could not reset your password.");
    } finally { setBusy(false); }
  }}>
    <p>Choose at least eight characters. This signs you out across devices.</p>
    <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label>
    <label>Repeat password<input name="repeat" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label>
    {message && <p role="alert">{message}</p>}
    <button className="primary" disabled={busy}>{busy?"Updating…":"Update password"}</button>
  </form>;
}
