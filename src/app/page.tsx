"use client";

import { useState } from "react";
import { parseDraft } from "../lib/domain/brief";

import { clarificationForQuote, scopeConflicts } from "../lib/domain/scope-conflicts";

type Draft = ReturnType<typeof parseDraft>;
type Item = {
  id: string; topic: string; revised: boolean; category: string; supported: boolean; conflict: boolean;
  source: string; start: number; quote: string; wording: string; question: string;
  fork?: Draft["findings"][number]["fork"];
  assumption: string; reviewed: boolean; selected: boolean; removed: boolean;
  evidence: readonly {start:number;end:number}[];
  history: string[]; pending: {text:string;question:string}[]; reply: string;
};
const bookingFork = {
  first:"Appointment request", firstImplication:"Staff review the requested time and confirm it with the patient.",
  second:"Instant reservation", secondImplication:"The site checks availability and confirms a slot immediately.",
};

function item(id: string, source: string, quote: string, start: number): Item {
  return { id, topic:quote.split(/\s+/).slice(0,5).join(" "), revised:false, source, quote, start, category:"deliverable", supported:true, conflict:false,
    wording:quote, question:"", assumption:"", reviewed:false, selected:false, removed:false,
    evidence:quote ? [{start,end:start+quote.length}] : [], history:[], pending:[], reply:"" };
}

export default function Home() {
  const [source,setSource] = useState("");
  const [items,setItems] = useState<Item[]>([]);
  const [started,start] = useState(false);
  const [busy,loading] = useState(false);
  const [notice,notify] = useState("");
  const [fallback,setFallback] = useState("");
  const [manual,setManual] = useState<{start:number;quote:string}|null>(null);
  function patch(id:string, changes:Partial<Item>) {
    setFallback("");
    setItems(old => old.map(i => i.id === id ? {...i,...changes} : i));
  }
  async function run() {
    loading(true); notify("");
    try {
      const res = await fetch("/api/analyse",{method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text:source})});
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      const draft: Draft = parseDraft([{id:"request",kind:"request",text:source}],body);
      setItems(draft.findings.map(f => {
        const e=f.evidence[0];
        return {...item(f.id,source,e?.quote ?? "",e?.start ?? 0), evidence:f.evidence, fork:f.fork, topic:f.topic || f.category, category:f.category, supported:f.status==="confirmed", conflict:f.conflict,
          wording:f.statement, question:draft.questions.find(q=>q.id===f.questionId)?.text ?? ""};
      })); start(true); notify("Draft ready for review.");
    } catch { notify("Analysis failed. Retry or draft manually. Your request is still here."); }
    finally { loading(false); }
  }
  const active=items.filter(i=>!i.removed);
  const reviewed=active.filter(i=>i.reviewed && i.supported && !i.conflict && !i.pending.length && i.category==="deliverable");
  const bullets = active.map(i => {
    const status = i.conflict || i.pending.length ? "Needs review"
      : !i.supported || i.wording !== i.quote ? "To be confirmed"
      : !i.reviewed ? "Needs review" : i.revised ? "Revised and reviewed" : "Reviewed";
    return { id:i.id, text:i.topic + " — " + status + ": " + i.wording + (i.question ? " Ask: " + i.question : "") };
  });
  async function copy(value:string) {
    try { await navigator.clipboard.writeText(value); setFallback(""); notify("Copied."); }
    catch { setFallback(value); notify("Select and copy the text below."); }
  }
  return <main style={{maxWidth:"48rem",margin:"auto",padding:"1rem",overflowWrap:"anywhere"}}>
    <h1 style={{fontSize:"2.25rem"}}>BriefReady</h1>
    <p>Paste a client request, review what needs clarification, then copy the agreed deliverables.</p>
    <p>Analyse sends your request to Groq. Manual drafting stays in this tab. Refreshing clears your work.</p>
    <label>Original request<textarea style={{width:"100%",minHeight:"8rem"}} maxLength={10000} value={source} readOnly={started||busy}
      onChange={e=>{setSource(e.target.value);setManual(null)}}
      onSelect={e=>{const el=e.currentTarget;setManual({start:el.selectionStart,quote:source.slice(el.selectionStart,el.selectionEnd)})}}/></label>
    {!started && <p><button disabled={busy||!source.trim()} onClick={run}>{busy?"Analysing…":"Analyse"}</button>{" "}
      <button disabled={busy||!source.trim()} onClick={()=>{start(true);notify("Select wording in the original request to add a deliverable.")}}>Draft manually</button></p>}
    <p role="status">{notice}</p>
    {started && <>
      <button disabled={!manual?.quote.trim()} onClick={()=>{if(manual){
        const added = item(crypto.randomUUID(),source,manual.quote,manual.start);
        if (scopeConflicts(source).some(c=>manual.start<c.end && manual.start+manual.quote.length>c.start)) {
          notify("The request both includes and excludes this feature. Clarify it with the client before adding a deliverable.");
          return;
        }
        const open = clarificationForQuote(source,manual.start,manual.start+manual.quote.length);
        if (open) {
          added.category=open.category;
          added.question=open.question;
          added.supported=false;
        }
        if (/\b(book|booking|appointments?|reservations?)\b/i.test(added.quote) && active.filter(i=>i.fork).length < 3) {
          added.fork = bookingFork;
          added.question = "What should happen after someone picks a time?";
        }
        setItems([...items,added]);setManual(null)
      }}}>Add selected text as a deliverable</button>
      <h2>Review findings</h2>
      {active.map(i=><section key={i.id} style={{borderTop:"1px solid",paddingBlock:"1rem"}}>
        <h3>{i.topic} · {i.conflict||i.pending.length?"Needs resolution":i.reviewed?"Reviewed":i.supported?"Needs review":"To be confirmed"}</h3>
        {i.quote && <blockquote style={{whiteSpace:"pre-wrap"}}>{i.evidence.map((e,n)=><span key={e.start}>
          {i.source.slice(n ? i.evidence[n-1].end : 0,e.start)}<mark>{i.source.slice(e.start,e.end)}</mark>
        </span>)}{i.source.slice(i.evidence.at(-1)?.end ?? 0)}</blockquote>}
        <label>Draft wording <input value={i.wording} onChange={e=>patch(i.id,{wording:e.target.value,reviewed:false,selected:false})}/></label>
        {i.wording!==i.quote && <p>To be confirmed. Review the source or record a client reply before adding this wording to the checklist.</p>}
        <p><label>Client question <input value={i.question} onChange={e=>patch(i.id,{question:e.target.value})}/></label></p>
        {i.fork && <fieldset>
          <legend>Scope fork · {i.topic}</legend>
          <p>{i.question}</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 14rem),1fr))",gap:"1rem"}}>
            <div><strong>{i.fork.first}</strong><p>{i.fork.firstImplication}</p></div>
            <div><strong>{i.fork.second}</strong><p>{i.fork.secondImplication}</p></div>
          </div>
          <p id={"interpretation-"+i.id}>Your choice helps frame the client question. Only reviewed client wording can enter the checklist.</p>
          <label>Working interpretation <select aria-describedby={"interpretation-"+i.id} value={i.assumption} onChange={e=>patch(i.id,{assumption:e.target.value})}>
            <option value="">Choose an interpretation</option>
            {[i.fork.first,i.fork.second,"Something else","Not decided"].map((o,n)=><option key={n}>{o}</option>)}
          </select></label>
        </fieldset>}
        <p><label>Client reply <textarea maxLength={10000} value={i.reply} onChange={e=>patch(i.id,{reply:e.target.value})}/></label>
        <button disabled={!i.reply.trim()} onClick={()=>patch(i.id,{pending:[...i.pending,{text:i.reply,question:i.question}],reply:"",reviewed:false,selected:false})}>Record reply</button></p>
        {i.pending.map((r,n)=>{
          const pending=i.pending.filter((_,position)=>position!==n);
          const history=[...i.history, ...(r.question ? ["Question: "+r.question] : []), "Client reply: "+r.text];
          return <div key={n}><blockquote>{r.text}</blockquote>
            <button onClick={()=>patch(i.id,{
              revised:true, history:[...history,"Earlier evidence: "+i.source],pending,source:r.text,start:0,quote:r.text,
              evidence:[{start:0,end:r.text.length}],wording:r.text,supported:true,conflict:i.conflict,reviewed:false,selected:false,
              category:i.fork && i.category==="scope" ? "deliverable" : i.category,question:pending.length?i.question:"",assumption:"",fork:undefined
            })}>Use this reply as the revised wording</button>{" "}
            <button onClick={()=>patch(i.id,{history,pending,reviewed:false,selected:false,question:pending.length || !i.revised ? i.question : ""})}>Keep current wording after comparison</button>{" "}
            <button onClick={()=>patch(i.id,{history,pending,supported:false,reviewed:false,selected:false,question:r.question || i.question || "What should be included?"})}>Keep decision open</button>
          </div>;
        })}
        {!!i.history.length && <details><summary>Evidence history</summary>{i.history.map((r,n)=><blockquote key={n}>{r}</blockquote>)}</details>}
        {i.supported && i.wording===i.quote && !i.conflict && !i.pending.length && !i.reviewed &&
          <label><input type="checkbox" checked={i.selected} onChange={e=>patch(i.id,{selected:e.target.checked})}/> I checked the highlighted wording in context</label>}
        {" "}<button onClick={()=>patch(i.id,{removed:true,reviewed:false})}>Exclude finding</button>
      </section>)}
      <button disabled={!active.some(i=>i.selected)} onClick={()=>setItems(items.map(i=>i.selected?{...i,reviewed:true,selected:false}:i))}>Confirm checked items</button>
      <h2 id="brief-heading">Revised brief</h2>
      <ul aria-labelledby="brief-heading">{bullets.map(b=><li key={b.id}>{b.text}</li>)}</ul>
      <h2>Export</h2>
      {active.filter(i=>i.category==="deliverable" && !reviewed.includes(i)).map(i=><p key={i.id}>Excluded: {i.wording} — {i.pending.length||i.conflict?"unresolved evidence":i.supported?"awaiting review":"to be confirmed"}.</p>)}
      <button disabled={!reviewed.length} onClick={()=>copy(reviewed.map(i=>"- "+i.quote).join("\n"))}>Copy checklist ({reviewed.length} reviewed)</button>{" "}
      <button disabled={!active.length} onClick={()=>copy(bullets.map(b=>"- "+b.text).join("\n"))}>Copy brief</button>{" "}
      <button disabled={!active.some(i=>i.question)} onClick={()=>copy([...active].sort((a,b)=>Number(a.category==="preference")-Number(b.category==="preference")).map(i=>i.question).filter(Boolean).join("\n"))}>Copy questions</button>
      {fallback && <textarea aria-label="Text to copy" readOnly value={fallback} onFocus={e=>e.target.select()}/>}
    </>}
  </main>;
}
