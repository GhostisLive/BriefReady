"use client";

import { useRef, useState } from "react";
import Assembly from "./Assembly";
import { Answers, Project, compose, example, liveProject, questions, unanswered } from "./project";

type Screen = "Request" | "Assembly" | "Brief";

export default function Workspace({ initialDemo }: { initialDemo: boolean }) {
  const [screen, setScreen] = useState<Screen>(initialDemo ? "Assembly" : "Request");
  const [project, setProject] = useState<Project | null>(initialDemo ? example : null);
  const [demo, setDemo] = useState(initialDemo);
  const [input, setInput] = useState(initialDemo ? example.source : "");
  const [answers, setAnswers] = useState<Answers>({});
  const [selected, setSelected] = useState("deadline");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const pieces = project?.pieces || [];
  const open = pieces.filter(p => unanswered(p,answers));
  const draft = manual ?? (project ? compose(project,answers) : "");

  function navigate(next: Screen) {
    notify("");
    setScreen(next);
  }
  async function submit() {
    notify("");
    if (!input.trim()) return notify("Paste a request first.");
    if (demo && input !== example.source) return notify("Use the sample for this preview. Live analysis is not connected.");
    if (project?.source === input && project.demo === demo) return navigate("Assembly");
    if (project && (manual !== null || Object.keys(answers).length) && !window.confirm("Replace the current project and its recorded answers and brief edits?")) return;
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
      setAnswers({});
      setManual(null);
      setStale(false);
      setSelected((next.pieces.find(p => p.type !== "confirmed") || next.pieces[0]).key);
      navigate("Assembly");
    } catch (error) { notify(error instanceof Error ? error.message : "Analysis failed. Please try again."); }
    finally { setBusy(false); }
  }
  function record(answer?: string) {
    const updated = {...answers};
    if (answer) updated[selected] = answer;
    else delete updated[selected];
    setAnswers(updated);
    setStale(manual !== null);
    notify(answer ? "Client answer recorded." : "Decision reopened.");
  }
  async function copy(kind: "questions" | "brief") {
    try {
      await navigator.clipboard.writeText(kind === "brief" ? draft : questions(open));
      notify(kind === "brief" ? "Brief copied." : "Open questions copied.");
    } catch {
      if (kind === "brief") { editor.current?.focus(); editor.current?.select(); }
      notify(kind === "brief" ? "Brief selected. Use your device’s copy command." : "Clipboard unavailable. Copy the open questions manually from the project brief.");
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
      <button key={s} aria-current={s === screen ? "page" : undefined} disabled={busy || (!project && s !== "Request")} className={s === screen ? "active" : ""} onClick={() => navigate(s)}>{s}</button>)}</nav></header>
    <main className="body">
    {screen === "Request" && <div className="intake">
      <section><div className="eyebrow">Before you start building</div><h1>Every project<br/>has missing<br/><span className="accent">pieces.</span></h1>
        <p className="intro">Find them before they become missed deadlines, unexpected work or difficult conversations.</p>
        <div className="previewtiles"><div>✓ Project scope</div><div>✓ Deliverables</div><div className="deadline">? Deadline</div><div className="gap">+ Budget</div></div>
      </section>
      <form className="paper" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="flex"><label htmlFor="request" className="mono">01 / CLIENT REQUEST</label><span aria-hidden="true">↳</span></div>
        <textarea id="request" placeholder="Paste your client’s request here…" maxLength={10000} disabled={busy} value={input} onChange={e => setInput(e.target.value)}/>
        <div className="rule"/><div className="flex"><span className="muted">Sample request</span><button type="button" disabled={busy} className="link" onClick={() => {setDemo(true); setInput(example.source); notify("");}}>Use example</button></div>
        <div className="disclosure">{demo ? <>Sample preview · <button type="button" className="link" onClick={() => {setDemo(false); setInput(""); notify("");}}>Use live analysis</button></> : "Live analysis sends your request to Groq for GPT-OSS processing."}</div>
        <button className="primary fullwidth submit" disabled={busy}>{busy ? "Analysing request…" : "Find the missing pieces →"}</button>
        <p role="status">{notice}</p>
      </form>
    </div>}
    {screen === "Assembly" && project && <Assembly project={project} answers={answers} selected={selected} select={key => {setSelected(key); notify("");}} record={record} copy={() => copy("questions")} brief={() => navigate("Brief")} notice={notice}/>}
    {screen === "Brief" && project && <>
      <div className="eyebrow">The project brief / 001</div><h1>A clearer<br/>starting point<span className="accent">.</span></h1>
      <p>Review and edit your brief before sharing it with the client.</p>
      <div className="paper document"><div className="flex mono"><label htmlFor="brief">{project.title.toUpperCase()}</label><span>{open.length ? open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span></div>
      <div className="rule"/><textarea id="brief" ref={editor} value={draft} onChange={e => {setManual(e.target.value); notify("");}}/></div>
      <div className="actions flex briefactions"><span role="status">{notice || (stale ? "Answers changed. Regenerate to update your edited draft." : "")}</span>
      <div><button className="outline" onClick={regenerate}>Regenerate</button><button className="primary" onClick={() => copy("brief")}>Copy brief ↗</button></div></div>
    </>}
    </main><footer className="footer"><div className="dots" aria-hidden="true">{pieces.map(p => <span key={p.key} className={answers[p.key] ? "answered" : p.type === "confirmed" ? "full" : ""}/>)}</div>
      <span className="mono" aria-live="polite">{project ? "DRAFT · " + open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span>
    </footer>
  </div>;
}
