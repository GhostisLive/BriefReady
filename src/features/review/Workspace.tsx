"use client";

import { useRef, useState } from "react";
import Assembly from "./Assembly";
import { Piece, candidate, checklist, openQuestions, Project, compose, example, liveProject, questions } from "./project";

type Screen = "Request" | "Assembly" | "Brief";

export default function Workspace({ initialDemo }: { initialDemo: boolean }) {
  const [screen, setScreen] = useState<Screen>(initialDemo ? "Assembly" : "Request");
  const [project, setProject] = useState<Project | null>(initialDemo ? example : null);
  const [demo, setDemo] = useState(initialDemo);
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
  const draft = manual ?? (project ? compose(project,answers) : "");

  function navigate(next: Screen) {
    notify("");
    setFallback("");
    setScreen(next);
  }
  async function submit() {
    notify("");
    if (!input.trim()) return notify("Paste a request first.");
    if (demo && input !== example.source) return notify("Use the sample for this preview. Choose live analysis for your own request.");
    if (project?.source === input && project.demo === demo && pieces.length) return navigate("Assembly");
    if (project && !window.confirm("Replace the current project and its recorded answers and brief edits?")) return;
    setFailed(false);
    setBusy(true);
    try {
      let next = example;
      if (!demo) {
        const response = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({text: input}) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Analysis failed. Please try again.");
        next = liveProject(input,result);
      }
      setProject(next);
      setManual(null);
      setStale(false);
      setSelected((next.pieces.find(p => p.type !== "confirmed") || next.pieces[0]).key);
      navigate("Assembly");
    } catch (error) { setFailed(true); notify(error instanceof Error ? error.message : "Analysis failed. Please try again."); }
    finally { setBusy(false); }
  }
  function update(key: string, patch: Partial<Piece>) {
    if (!project) return;
    setProject({...project, pieces: pieces.map(p => p.key === key ? {...p, ...patch} : p)});
    if (manual !== null && ("question" in patch || "reply" in patch || "edit" in patch)) setStale(true);
    setFallback("");
    notify("");
  }
  async function copy(kind: "questions" | "brief" | "checklist") {
    const value = kind === "brief" ? draft : kind === "questions" ? questions(open) : list;
    setFallback("");
    try {
      await navigator.clipboard.writeText(value);
      notify(kind === "brief" ? "Brief copied." : kind === "questions" ? "Open questions copied." : "Checklist copied.");
    } catch {
      if (kind === "brief") { editor.current?.focus(); editor.current?.select(); }
      else setFallback(value);
      notify("Clipboard unavailable. Select the text and copy manually.");
    }
  }
  function regenerate() {
    if (manual !== null && !window.confirm("Replace your manual edits with a regenerated brief?")) return;
    setManual(null);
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
    <nav className="nav" aria-label="Project workflow">{(["Request","Assembly","Brief"] as const).map(s =>
      <button key={s} aria-current={s === screen ? "page" : undefined} disabled={busy || (s === "Assembly" && !pieces.length) || (!project && s !== "Request")} className={s === screen ? "active" : ""} onClick={() => navigate(s)}>{s}</button>)}</nav></header>
    <main className="body">
    {screen === "Request" && <div className="intake">
      <section><h1>Every project<br/>has missing<br/><span className="accent">pieces.</span></h1>
        <p className="intro">Paste a client request to see what is confirmed, what is unclear and what to ask next.</p>
        <div className="previewtiles" aria-hidden="true"/>
      </section>
      <form className="paper" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="flex"><label htmlFor="request" className="mono">01 / CLIENT REQUEST</label><button type="button" disabled={busy} className="link" onClick={() => {setDemo(true); setInput(example.source); notify("");}}>Use example</button></div>
        <textarea id="request" placeholder="Paste your client’s request here…" maxLength={10000} disabled={busy} value={input} onChange={e => {setInput(e.target.value); setFailed(false);}}/>
        <div className="count">{input.length.toLocaleString("en-US")} / 10,000</div>
        <div className="disclosure">{demo ? <>Sample preview · <button type="button" className="link" onClick={() => {setDemo(false); if (input === example.source) setInput(""); notify("");}}>Use live analysis</button></> : "Live analysis sends your request to Groq for GPT-OSS processing. Remove sensitive details before sending."}</div>
        <button className="primary fullwidth submit" disabled={busy}>{busy ? "Analysing request…" : "Find the missing pieces →"}</button>
        {failed && !demo && <button type="button" className="outline" disabled={busy || !input.trim()} onClick={() => {
          if (project && !window.confirm("Replace your current project with a manual draft?")) return;
          setProject({title:"Manual draft", source:input, overview:input, pieces:[], demo:false});
          setManual("Project brief — manual draft\n\nOriginal request\n" + input + "\n\nScope — To be confirmed\n\nClient questions\n");
          setStale(false);
          navigate("Brief");
        }}>Draft manually</button>}
        <p role="status">{notice}</p>
      </form>
    </div>}
    {screen === "Assembly" && project && pieces.length > 0 && <Assembly project={project} answers={answers} selected={selected} select={key => {setSelected(key); notify("");}} update={update} copy={() => copy("questions")} brief={() => navigate("Brief")} notice={notice}/>}
    {screen === "Brief" && project && <>
      <div className="briefheading">
        <h1>Project brief</h1>
        <p>Edit the draft below before sharing it with your client.</p>
      </div>
      <div className="paper document"><div className="flex mono"><label htmlFor="brief">{project.title.toUpperCase()}</label><span>{open.length ? open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span></div>
      <div className="rule"/><textarea id="brief" ref={editor} value={draft} onChange={e => {setManual(e.target.value); notify("");}}/></div>
      <div className="actions flex briefactions"><span role="status">{notice || (stale ? "Review changed. Regenerate to update your edited draft." : "")}</span>
      <div>{pieces.length > 0 && <button className="outline" onClick={regenerate}>Regenerate</button>}<button className="primary" onClick={() => copy("brief")}>Copy brief ↗</button></div></div>
      {pieces.length > 0 && <section className="paper reviewtools">
        <h2>Reviewed deliverables</h2>
        <p>Check the evidence before including a deliverable. Only select a reply if it explicitly confirms work.</p>
        {pieces.filter(p => candidate(p)).map(p =>
          <label key={p.key}><input type="checkbox" checked={!!p.reviewed} onChange={e => update(p.key,{reviewed:e.target.checked})}/> {p.reply ? "Confirm reply as a deliverable · " : ""}{candidate(p)}</label>)}
        <pre>{list || "No reviewed deliverables yet."}</pre>
        <button className="outline" disabled={!list} onClick={() => copy("checklist")}>Copy checklist</button>
      </section>}
    </>}
    {fallback && <textarea className="answer" aria-label="Copy manually" readOnly value={fallback} onFocus={e => e.target.select()}/>}
    </main><footer className="footer"><span>Refreshing clears this session.</span><div className="dots" aria-hidden="true">{pieces.map(p => <span key={p.key} className={answers[p.key] ? "answered" : p.type === "confirmed" ? "full" : ""}/>)}</div>
      <span className="mono" aria-live="polite">{project ? "DRAFT · " + open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span>
    </footer>
  </div>;
}
