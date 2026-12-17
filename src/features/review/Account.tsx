import { useEffect, useRef, useState } from "react";

type Entry = {id:number;body:string;created:number};
type History = {name:string|null;items:Entry[];more?:boolean};

export async function accountAction(data:object) {
  const response = await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export default function Account({name,setName,restore,busy}:{
  name:string|null;setName:(name:string|null)=>void;restore:(body:string)=>boolean;busy:boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [register,setRegister] = useState(false);
  const [history,setHistory] = useState<History>({name:null,items:[]});
  const [message,setMessage] = useState("");
  const [waiting,setWaiting] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/account",{signal:controller.signal}).then(r=>r.json()).then(data=>setName(data.name)).catch(()=>{});
    return ()=>controller.abort();
  },[setName]);

  async function run(task:()=>Promise<void>) {
    setWaiting(true);
    setMessage("");
    try { await task(); }
    catch (err) { setMessage(err instanceof Error ? err.message : "Try again."); }
    finally { setWaiting(false); }
  }
  async function refresh(before?:number) {
    const response = await fetch("/api/account"+(before ? "?before="+before : ""));
    if (!response.ok) throw new Error("History unavailable.");
    const data:History = await response.json();
    if (data.name!==name) {
      setHistory({name:null,items:[]});
      throw new Error("Account changed. Refresh the page.");
    }
    setHistory(before ? {...data,items:[...history.items,...data.items]} : data);
  }
  return <>
    <button className="outline accountButton" disabled={busy || waiting} onClick={()=>{
      setMessage("");
      setRegister(false);
      modal.current?.showModal();
      if (name) void run(()=>refresh());
    }}>{name ? "Request history" : "Sign in"}</button>
    <dialog ref={modal} className="accountPanel" aria-labelledby="accountTitle">
      <div className="flex"><h2 id="accountTitle">{name ? "Request history" : register ? "Create account" : "Sign in"}</h2>
        <button className="link" disabled={waiting} onClick={()=>modal.current?.close()}>Close</button></div>
      {name ? <>
        <div className="flex"><b>{name}</b><button className="link" disabled={waiting} onClick={()=>void run(async()=>{
          await accountAction({action:"logout"});
          window.location.replace("/");
        })}>Sign out</button></div>
        <p>Open a saved request to edit or analyse it again.</p>
        {!waiting && !history.items.length && !message && <p>No saved requests yet.</p>}
        {history.items.map(item=><article key={item.id}>
          <small>{new Date(item.created).toLocaleString()}</small>
          <p>{item.body}</p>
          <button className="outline" disabled={waiting} onClick={()=>{if(restore(item.body)) modal.current?.close();}}>Open request</button>
          <button className="link" disabled={waiting} onClick={()=>void run(async()=>{
            if (!confirm("Permanently delete this saved request?")) return;
            await accountAction({action:"delete",id:item.id,name});
            await refresh();
          })}>Delete</button>
        </article>)}
        {history.more && <button className="outline" disabled={waiting} onClick={()=>void run(()=>refresh(history.items.at(-1)?.id))}>Load older requests</button>}
      </> : <form onSubmit={event=>{
        event.preventDefault();
        const form=event.currentTarget;
        const fields=new FormData(form);
        void run(async()=>{
          const result=await accountAction({action:register?"register":"login",email:register ? fields.get("email") : undefined,name:fields.get("username"),password:fields.get("password")});
          form.reset();
          setName(result.name);
          modal.current?.close();
        });
      }}>
        <p>Save requests on this server and reopen them from your account.</p>
        {register && <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
        <label>Username<input name="username" autoComplete="username" required pattern="[A-Za-z0-9_\-]{3,32}" title="3–32 letters, numbers, underscores or hyphens"/></label>
        <label>Password<input name="password" type="password" required minLength={4} maxLength={128} autoComplete={register?"new-password":"current-password"}/></label>
        <p>Use 3–32 letters, numbers, underscores or hyphens for your username and at least 4 characters for your password.</p>
        <button className="primary" disabled={waiting}>{register?"Create account":"Sign in"}</button>
        <button type="button" className="link" disabled={waiting} onClick={()=>{setRegister(!register);setMessage("");}}>{register?"Back to sign in":"Create account"}</button>
      </form>}
      {message && <p role="alert">{message}</p>}
    </dialog>
  </>;
}
