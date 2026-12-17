"use client";

import { useRef, useState } from "react";
import Account, { accountAction } from "./Account";
import Assembly from "./Assembly";
import { updatePieces, Piece, candidate, checklist, openQuestions, Project, compose, example, examples, liveProject, questions, blockerProgress, priorities } from "./project";

type Screen = "Request" | "Review" | "Brief";

export default function Workspace({ initialDemo }: { initialDemo: boolean }) {
  const [session, setSession] = useState(0);
  return <ProjectSession key={session} initialDemo={initialDemo && session === 0} reset={() => setSession(session + 1)}/>;
}

function ProjectSession({ initialDemo, reset }: { initialDemo: boolean; reset: () => void }) {
  const [name,setName] = useState<string|null>(null);
  const [saved,setSaved] = useState("");
  const [screen, setScreen] = useState<Screen>(initialDemo ? "Review" : "Request");
  const [project, setProject] = useState<Project | null>(initialDemo ? example : null);
  const [sample, setSample] = useState<Project | null>(initialDemo ? example : null);
  const demo = !!sample;
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState("");
  const [previous, setPrevious] = useState("");
  const request = useRef<HTMLTextAreaElement>(null);
  const [input, setInput] = useState(initialDemo ? example.source : "");
  const [failed, setFailed] = useState(false);
  const [fallback, setFallback] = useState("");
  const [selected, setSelected] = useState("deadline");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const pieces = project?.pieces || [];
  const answers = Object.fromEntries(pieces.flatMap(p => p.reply?.reviewed ? [[p.key, p.reply.text] as const] : []));
  const open = openQuestions(pieces, answers);
  const list = checklist(pieces);
  const eligible = pieces.filter(p => candidate(p));
  const selectedDeliverables = eligible.filter(p => p.reviewed);
  const draft = manual ?? (project ? compose(project,answers) : "");

  function navigate(next: Screen) {
    notify("");
    setFallback("");
    setScreen(next);
    setPreview(false);
    setCopied("");
  }
  async function saveRequest() {
    if (!name || !input.trim() || saved===input) return;
    await accountAction({action:"save",name,body:input});
    setSaved(input);
  }
  async function submit() {
    notify("");
    if (!input.trim()) {
      request.current?.focus();
      return notify("Paste a request first.");
    }
    if (sample && input !== sample.source) return notify("Use the sample for this preview. Choose live analysis for your own request.");
    if (project?.source === input && project.demo === demo && pieces.length) return navigate("Review");
    if (project && !window.confirm("Replace the current project and its recorded answers and brief edits?")) return;
    setFailed(false);
    setBusy(true);
    try {
      let next = sample ?? example;
      if (!demo) {
        await saveRequest();
        const response = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({text: input}), signal: AbortSignal.timeout(35000) });
        const result = await response.json().catch(() => { throw new Error("The analysis service returned an unreadable response."); });
        if (!response.ok) throw new Error(result.error || "Analysis failed. Please try again.");
        next = liveProject(input,result);
      }
      setProject(next);
      setManual(null);
      setStale(false);
      setSelected((openQuestions(next.pieces,{})[0] || next.pieces[0]).key);
      navigate("Review");
    } catch (error) {
      setFailed(true);
      if (error instanceof Error && error.name === "TimeoutError") notify("Analysis timed out.");
      else if (error instanceof TypeError) notify("Could not connect to the analysis service.");
      else notify(error instanceof Error && error.name === "Error" ? error.message : "Could not verify the findings.");
    }
    finally { setBusy(false); }
  }
  function update(key: string, patch: Partial<Piece>) {
    if (!project) return;
    setProject(current => current && ({...current, pieces: updatePieces(current.pieces,key,patch)}));
    setCopied("");
    if (manual !== null && ("priority" in patch || "question" in patch || "reply" in patch || "edit" in patch)) setStale(true);
    setFallback("");
    notify("");
  }
  async function copy(kind: "questions" | "brief" | "checklist" | "all") {
    const exports = {
      brief: draft,
      questions: questions(open),
      checklist: list,
      all: [draft, "Reviewed deliverables", list || "None selected.", "Questions for the client", questions(open) || "None outstanding."].join("\n\n"),
    };
    const value = exports[kind];
    setCopied("");
    setFallback("");
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      notify({brief:"Brief copied.", questions:"Open questions copied.", checklist:"Checklist copied.", all:"All sections copied."}[kind]);
    } catch {
      if (kind === "brief" && !preview) {
        editor.current?.focus();
        editor.current?.select();
      } else setFallback(value);
      notify("Clipboard unavailable. Select the text and copy manually.");
    }
  }
  function regenerate() {
    if (manual !== null && !window.confirm("Replace your manual edits with a regenerated brief?")) return;
    setManual(null);
    setFallback("");
    setCopied("");
    setStale(false);
    notify("Brief regenerated.");
  }
  return <div className="briefready">
    <header><div className="brand"><svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="17" y="1" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="1" y="17" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="18" y="18" width="11" height="11" rx="2" fill="none" stroke="#253E34" strokeWidth="2" strokeDasharray="3 2"/>
    </svg>briefready.</div>
    <nav className="nav" aria-label="Project workflow">{(["Request","Review","Brief"] as const).map(s =>
      <button key={s} aria-current={s === screen ? "page" : undefined} disabled={busy || (s === "Review" && !pieces.length) || (!project && s !== "Request")} className={s === screen ? "active" : ""} onClick={() => navigate(s)}>{s}</button>)}</nav>
    <Account name={name} setName={setName} busy={busy} restore={body=>{
      if ((project || input.trim() && input!==body) && !confirm("Replace the current request and any unsaved work?")) return false;
      setProject(null);
      setSample(null);
      setManual(null);
      setInput(body);
      setSaved(body);
      setPrevious("");
      setFailed(false);
      setStale(false);
      navigate("Request");
      return true;
    }}/></header>
    <main key={screen} className="body">
    {screen === "Request" && <div className="intake">
      <section><h1>Every project<br/>has missing<br/><span className="accent">pieces.</span></h1>
        <p className="intro">Paste a client request. Get a draft brief with confirmed work, missing details and questions to ask.</p>
        <div className="previewtiles" aria-hidden="true">
          <span className="scopePiece"/>
          <span className="middlePiece"/>
          <span className="clockPiece"/>
          <span className="questionPiece"/>
        </div>
      </section>
      <form className="paper" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="flex"><label htmlFor="request" className="mono">01 / CLIENT REQUEST</label><select aria-label="Offline example" disabled={busy} value={sample?.title ?? ""} onChange={event => {
          const chosen = examples.find(item => item.title === event.target.value);
          if (!chosen) return;
          if (!demo) setPrevious(input);
          setSample(chosen);
          setInput(chosen.source);
          setFailed(false);
          notify("");
        }}>
          <option disabled value="">Try an example</option>
          {examples.map(item => <option key={item.title}>{item.title}</option>)}
        </select></div>
        <textarea id="request" ref={request} aria-describedby="privacy count" placeholder="Paste your client’s request here…" maxLength={10000} disabled={busy} value={input} onChange={e => {setInput(e.target.value); setFailed(false); notify("");}}/>
        <div id="count" className="count">{input.length >= 9500 && <strong>{10000-input.length} {input.length === 9999 ? "character" : "characters"} left · </strong>}{input.length.toLocaleString("en-US")} / 10,000</div>
        <div className="disclosure" id="privacy">{demo ? <>Offline preview · <button type="button" className="link" onClick={() => {setSample(null); setFailed(false); if (input === sample.source) setInput(previous); notify("");}}>Use live analysis</button></> : <><strong>Remove sensitive details first.</strong> Live analysis sends your request to Groq (GPT-OSS).</>}</div>
        {name && !demo && <div className="saveRow">
          <span>Live requests save to {name} before analysis.</span>
          <button type="button" className="link" disabled={busy || !input.trim() || saved===input} onClick={async()=>{
            setBusy(true);
            try { await saveRequest(); notify("Request saved."); }
            catch { notify("Could not save. Check your account and try again."); }
            finally { setBusy(false); }
          }}>{saved===input && saved ? "Saved" : "Save request"}</button>
        </div>}
        {busy && <progress className="fullwidth" aria-label="Analysing request"/>}
        <p role="status" className="feedback">{busy ? "Checking the request for evidence and open questions…" : notice}</p>
        {failed && !demo && <p>Your request is still here. Retry or start a draft from the original text.</p>}
        <button className="primary fullwidth submit" disabled={busy}>{busy ? "Analysing request…" : failed && !demo ? "Retry analysis" : "Find the missing pieces →"}</button>
        {failed && !demo && <button type="button" className="outline" disabled={busy || !input.trim()} onClick={() => {
          if (project && !window.confirm("Replace your current project with a manual draft?")) return;
          setProject({title:"Manual draft", source:input, overview:input, pieces:[], demo:false});
          setManual("Project brief — manual draft\n\nOriginal request\n" + input + "\n\nScope — To be confirmed\n\nClient questions\n");
          setStale(false);
          navigate("Brief");
        }}>Draft manually</button>}
      </form>
    </div>}
    {screen === "Review" && project && pieces.length > 0 && <Assembly project={project} answers={answers} selected={selected} select={key => {setSelected(key); notify("");}} update={update} copy={() => copy("questions")} brief={() => navigate("Brief")} notice={notice}/>}
    {screen === "Brief" && project && <>
      <div className="briefheading">
        <h1>Project brief</h1>
        {pieces.length ? <div className="briefProgress">
          <progress aria-label="Decisions covered" value={pieces.length-open.length} max={pieces.length}/>
          <span>{pieces.length-open.length} of {pieces.length} decisions covered</span>
          <strong>{blockerProgress(open)}</strong>
          {open.length > 0 && <button className="link" onClick={() => { setSelected(open[0].key); navigate("Review"); }}>
            Review {open.length} open decision{open.length === 1 ? "" : "s"} →
          </button>}
        </div> : <p>Manual draft · Check the original request, add confirmed scope and list your open questions.</p>}
      </div>
      <div className="paper document"><div className="flex">
        <label className="mono" htmlFor={preview ? undefined : "brief"}>{project.title.toUpperCase()}</label>
        <div className="briefModes" role="group" aria-label="Brief view">
          <button aria-pressed={!preview} onClick={() => setPreview(false)}>Edit brief</button>
          <button aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
        </div>
      </div>
      <div className="rule"/><article hidden={!preview} className="draftPreview">{draft.split("\n").map((line,i) => {
        if (priorities.some(label=>label===line)) return <h3 key={i}>{line}</h3>;
        if (line.startsWith("• ")) return <div className="briefItem" key={i}>{line.slice(2)}</div>;
        const decision = /^(\d+)\. (.+) — To be confirmed$/.exec(line);
        if (decision) return <div className="briefDecision" key={i}>
          <strong>{decision[1]}. {decision[2]}</strong>
          <mark className="active">To be confirmed</mark>
        </div>;
        if (/^\s+(?:“|Client wording —)/.test(line)) return <div key={i} className="evidenceLine">{line}</div>;
        if (["Project overview","Original request","Confirmed scope","Confirmed constraints","Client answers","Open decisions and client questions","Client questions"].includes(line)) return <h2 key={i}>{line}</h2>;
        return <div key={i}>{line.split(/(To be confirmed)/g).map((part,j) => part === "To be confirmed" ? <mark key={j} className="active">{part}</mark> : part)}</div>;
      })}</article>
      {!preview && <textarea id="brief" ref={editor} value={draft} onChange={e => {setManual(e.target.value); setCopied(""); setFallback(""); notify("");}}/>}</div>
      <div className="actions flex briefactions"><span role="status">{notice || (stale ? "Review changed. Rebuild from review to update your edited draft." : "")}</span>
      <div>{pieces.length > 0 && <button className="outline" onClick={regenerate}>Rebuild from review</button>}<button className="primary" onClick={() => copy("brief")}>{copied === "brief" ? "Brief copied" : "Copy brief ↗"}</button></div></div>
      {pieces.length > 0 && <section className="paper reviewtools checklist">
        <div className="flex checklistHeading">
          <h2>Reviewed deliverables</h2>
          {!!eligible.length && <span>{selectedDeliverables.length} of {eligible.length} selected</span>}
        </div>
        <p>{eligible.length ? "Select only work the client has explicitly confirmed." : "No eligible deliverables yet. Check the request and client answers in Review."}</p>
        {eligible.length > 0 && <div className="checklistBody"><div>
        {eligible.map(p =>
          <label key={p.key}><input type="checkbox" checked={!!p.reviewed} onChange={e => update(p.key,{reviewed:e.target.checked})}/>
            <span>{p.reply && <small>Client reply</small>}{candidate(p)}</span>
          </label>)}
        </div>
        <div className="listPreview"><h3>Checklist preview</h3>
          <div aria-live="polite">
            {selectedDeliverables.length ? <ul>
              {selectedDeliverables.map(p => <li key={p.key}>{candidate(p)}</li>)}
            </ul> : <p>Select a deliverable to see it here.</p>}
          </div>
        </div></div>}
        <div className="exportActions">
          <button className="outline" disabled={!list} onClick={() => copy("checklist")}>{copied === "checklist" ? "Checklist copied" : "Copy checklist"}</button>
          <button className="primary" onClick={() => copy("all")}>{copied === "all" ? "All sections copied" : "Copy everything"}</button>
        </div>
      </section>}
    </>}
    {fallback && <textarea className="answer" aria-label="Copy manually" readOnly value={fallback} onFocus={e => e.target.select()}/>}
    {project && <button className="link resetProject" disabled={busy} onClick={() => {
      if (window.confirm("Discard this request, answers and edits and start a new project?")) reset();
    }}>Start new project</button>}
    </main><footer className="footer"><span>{name ? "Only saved request text survives refresh." : "Refreshing clears this session."}</span><div className="dots" aria-hidden="true">{pieces.map(p => <span key={p.key} className={answers[p.key] ? "answered" : p.type === "confirmed" ? "full" : ""}/>)}</div>
      <span className="mono" aria-live="polite">{project ? "DRAFT · " + open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span>
    </footer>
  </div>;
}
