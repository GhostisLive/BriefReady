"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Account, { accountAction } from "./Account";
import { ActionIcon, LibraryFilters, LibraryTitle, SavedTime } from "./Library";
import Assembly from "./Assembly";
import { updatePieces, Piece, candidate, checklist, openQuestions, Project, compose, example, examples, liveProject, questions, projectProgress, readiness, blockerProgress, priorities } from "./project";

const guestKey="briefready.guest.v1";
function clearGuest() {
  try { sessionStorage.removeItem(guestKey); } catch { /* storage disabled */ }
}
type Screen = "Request" | "Review" | "Brief";
type Snapshot = { id:string; revision:string; archived:boolean; created:number; project: Project; manual: string | null; stale: boolean; draft: string; status: string };

function titledVersion(version:Snapshot, title:string) {
  const project = {...version.project,title};
  const replies = Object.fromEntries(project.pieces.flatMap(piece =>
    piece.reply?.reviewed ? [[piece.key,piece.reply.text]] : []));
  return {...version,project,draft:version.stale ? compose(project,replies) : version.manual ?? compose(project,replies),
    revision:crypto.randomUUID(),created:Date.now()};
}

const briefHeadings = ["Exclusions","Client responsibilities","Dependencies","Assumptions to confirm","Project overview","Original request","Confirmed scope","Confirmed constraints","Client answers","Open decisions and client questions","Client questions"];

async function downloadDocx(text:string) {
  const {Document,Paragraph,HeadingLevel,Packer,Footer,PageNumber,TextRun,AlignmentType} = await import("docx");
  const children = text.split("\n").map((line,index)=>{
    const section = briefHeadings.includes(line);
    const heading = index===0 ? HeadingLevel.TITLE : section ? HeadingLevel.HEADING_1 :
      priorities.some(label=>label===line) ? HeadingLevel.HEADING_2 : undefined;
    return new Paragraph({children:[new TextRun({text:line, font:heading ? "Calibri" : "Georgia", color:heading ? "254C3C" : "23372E", size:index===0 ? 36 : heading ? 26 : 22, bold:!!heading})], heading, keepNext:!!heading, widowControl:true,
      spacing:{before:section ? 180 : 0, after:80, line:300}});
  });
  const footer = new Footer({children:[new Paragraph({
    alignment:AlignmentType.RIGHT,
    children:[new TextRun({children:["BriefReady   /   ", PageNumber.CURRENT],size:18,color:"53675D"})]
  })]});
  const blob = await Packer.toBlob(new Document({sections:[{children,footers:{default:footer}}]}));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "BriefReady.docx";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export default function Workspace({ cloud, initialDemo }: { cloud:boolean; initialDemo: boolean }) {
  const [session, setSession] = useState(0);
  const [versions, setVersions] = useState<Snapshot[]>([]);
  const [name,setName] = useState<string|null>(null);
  const [guest,setGuest] = useState(false);
  const [sync,setSync] = useState("");
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/account",{signal:controller.signal}).then(r=>r.json()).then(data=>{
      if(controller.signal.aborted) return;
      setName(current=>current ?? data.name);
      setGuest(data.name===null);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if (!name) return;
    const controller = new AbortController();
    fetch("/api/account?versions=1",{signal:controller.signal}).then(response=>response.json()).then(data=>{
      if (data.name!==name) throw Error();
      setVersions(current=>[...current,...data.versions.filter((item:Snapshot)=>!current.some(v=>v.revision===item.revision))]);
    }).catch(()=>{if (!controller.signal.aborted) setSync("Could not load projects. Refresh to retry.");});
    return ()=>controller.abort();
  },[name]);
  const save = useCallback((version:Snapshot, confirmFirst=false)=>{
    if (!confirmFirst) setVersions(current=>[version,...current]);
    if (!name) return Promise.resolve(false);
    pending.current++;
    setSync("Saving version…");
    const result = queue.current.then(async()=>{
      await accountAction({action:"version",name,version});
      if (confirmFirst) setVersions(current=>[version,...current]);
      if (pending.current===1) setSync("Version saved");
      return true;
    }).catch(()=>{
      setSync(confirmFirst ? "Rename failed." : "Save failed. Save the version again before leaving.");
      return false;
    })
      .finally(()=>{pending.current--;});
    queue.current = result.then(()=>{});
    return result;
  },[name]);
  async function removeProject(id:string) {
    await queue.current;
    await accountAction({action:"deleteProject",name,id});
    setVersions(current=>current.filter(version=>version.id!==id));
    setSync("Project deleted.");
  }
  return <ProjectSession guest={guest && !name} cloud={cloud} key={session} name={name} setName={setName} sync={sync} versions={versions} save={save} removeProject={removeProject} initialDemo={initialDemo && session === 0} reset={() => setSession(session + 1)}/>;
}

function ProjectSession({ guest, cloud, initialDemo, reset, versions, save, name, setName, sync, removeProject }: {
  removeProject:(id:string)=>Promise<void>;
  guest:boolean; cloud:boolean; name:string|null; setName:(name:string|null)=>void; sync:string;
  initialDemo: boolean; reset: () => void; versions: Snapshot[]; save: (snapshot: Snapshot, confirmFirst?:boolean) => Promise<boolean>;
}) {
  const [library,setLibrary] = useState(false);
  const renameDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [target,setTarget] = useState<Snapshot|null>(null);
  const [deleting,setDeleting] = useState(false);
  const [deleteError,setDeleteError] = useState("");
  const [renameId,setRenameId] = useState("");
  const [titleInput,setTitleInput] = useState("");
  const [renaming,setRenaming] = useState(false);
  const [renameError,setRenameError] = useState("");
  const [comparison, setComparison] = useState<Snapshot | null>(null);
  const [projectId,setProjectId] = useState("");
  const [search,setSearch] = useState("");
  const [sort,setSort] = useState("Last updated");
  const [filter,setFilter] = useState("Active");
  const [undo,setUndo] = useState<Project|null>(null);
  const [dark,setDark] = useState(false);
  useEffect(()=>{
    document.documentElement.classList.remove("dark");
    const frame = requestAnimationFrame(()=>setDark(false));
    return ()=>cancelAnimationFrame(frame);
  },[]);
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
  const [saving, setSaving] = useState(false);
  const [analysis, setAnalysis] = useState<AbortController | null>(null);
  const [elapsed,setElapsed] = useState(0);
  useEffect(()=>{
    if (!analysis) return;
    const start = Date.now();
    const timer = setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000);
    return ()=>clearInterval(timer);
  },[analysis]);
  const [retryIn, setRetryIn] = useState(0);
  const busy = saving || !!analysis;
  useEffect(() => {
    if (!retryIn) return;
    const timer = setTimeout(() => setRetryIn(retryIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [retryIn]);
  const [manual, setManual] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [remember,setRemember]=useState(false);
  const [canRestore,setCanRestore]=useState(false);
  const [storageError,setStorageError]=useState(false);
  useEffect(()=>{
    if(!guest || demo) return;
    const frame=requestAnimationFrame(()=>{
      try { setCanRestore(!!sessionStorage.getItem(guestKey)); }
      catch { setStorageError(true); }
    });
    return ()=>cancelAnimationFrame(frame);
  },[guest,demo]);
  useEffect(()=>{
    if(!guest || !remember || demo || project?.demo) return;
    try {
      sessionStorage.setItem(guestKey,JSON.stringify({input,project,manual,screen,selected,stale}));
    } catch {
      const frame=requestAnimationFrame(()=>setStorageError(true));
      return ()=>cancelAnimationFrame(frame);
    }
  },[guest,remember,demo,input,project,manual,screen,selected,stale]);
  function forgetGuest() {
    clearGuest();
    setCanRestore(false);
    setRemember(false);
  }
  function restoreGuest() {
    try {
      const data=JSON.parse(sessionStorage.getItem(guestKey) ?? "null");
      if(!data || typeof data.input!=="string" || data.input.length>10000 ||
         (data.manual!==null && typeof data.manual!=="string") ||
         !["Request","Review","Brief"].includes(data.screen) ||
         (!data.project && data.screen!=="Request") ||
         (data.project && (data.project.demo || typeof data.project.source!=="string" ||
           !Array.isArray(data.project.pieces) || !data.project.pieces.every((p:Piece)=>p && typeof p.name==="string" && Array.isArray(p.evidence)))))
        throw Error();
      if((input || project) && !confirm("Replace your current work with the saved guest draft?")) return;
      setInput(data.input); setProject(data.project); setManual(data.manual);
      setStale(!!data.stale); setSelected(data.selected); setScreen(data.screen);
      setCanRestore(false); setRemember(true); setFailed(false); notify("");
    } catch { forgetGuest(); notify("This guest draft could not be read."); }
  }
  const editor = useRef<HTMLTextAreaElement>(null);
  const pieces = project?.pieces || [];
  const hasReview = pieces.length>0 || !!project?.dismissed?.length;
  const answers = Object.fromEntries(pieces.flatMap(p => p.reply?.reviewed ? [[p.key, p.reply.text] as const] : []));
  const open = openQuestions(pieces, answers);
  const list = checklist(pieces);
  const eligible = pieces.filter(p => candidate(p));
  const selectedDeliverables = eligible.filter(p => p.reviewed);
  const draft = String(stale && project ? compose(project,answers) : manual ?? (project ? compose(project,answers) : ""));
  const latest = useMemo(()=>{
    const seen = new Set<string>();
    return versions.filter(version=>{
      if (seen.has(version.id)) return false;
      seen.add(version.id);
      return true;
    });
  },[versions]);
  const active = latest.find(version=>version.id===projectId);
  const visible = (filter==="History" ? versions : latest).filter(version=>{
    if (filter!=="History" && version.archived!==(filter==="Archived")) return false;
    return (version.project.title+" "+version.draft+" "+version.project.source).toLowerCase().includes(search.trim().toLowerCase());
  });
  if (sort==="Name") visible.sort((a,b)=>a.project.title.localeCompare(b.project.title));
  if (sort==="Readiness") visible.sort((a,b)=>{
    const left = projectProgress(a.project);
    const right = projectProgress(b.project);
    if (!left.total || !right.total) return Number(!!right.total)-Number(!!left.total);
    return left.blockers-right.blockers || right.covered/right.total-left.covered/left.total;
  });
  const remaining = open.length;
  const snapshot = useMemo(()=>project && ({
    project, manual, stale, draft, id:projectId, archived:false,
    status: stale ? "Rebuild needed" : !project.pieces.length ? (project.dismissed?.length ? "All dismissed" : "Manual draft") : remaining ? remaining===1 ? "1 open decision" : remaining+" open decisions" : "Ready for review"
  }),[project,manual,stale,draft,projectId,remaining]);
  const checkpoint = useCallback(()=>{
    if (!snapshot) return;
    const id = snapshot.id || crypto.randomUUID();
    setProjectId(id);
    save({...snapshot,id,revision:crypto.randomUUID(),created:Date.now()});
  },[snapshot,save]);
  const dirty = !!(name && snapshot && !snapshot.project.demo && !active?.archived &&
    (active?.project!==snapshot.project || active.manual!==snapshot.manual || active.stale!==snapshot.stale));
  useEffect(()=>{
    if (!dirty || renaming || deleting) return;
    const timer = setTimeout(checkpoint,900);
    return ()=>clearTimeout(timer);
  },[dirty,checkpoint,renaming,deleting]);
  const saveNotice = dirty ? "Unsaved changes" : active?.archived ? "Archived · Autosave paused" : sync;
  useEffect(()=>{
    if (!dirty && !sync.startsWith("Saving") && !sync.startsWith("Save failed")) return;
    const warn = (event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,sync]);

  function navigate(next: Screen) {
    setLibrary(false);
    setComparison(null);
    notify("");
    setFallback("");
    setScreen(next);
    requestAnimationFrame(()=>{
      document.querySelector<HTMLElement>("main")?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"instant"});
    });
    setPreview(false);
    setCopied("");
  }
  async function saveRequest() {
    if (!name || !input.trim() || saved===input) return;
    await accountAction({action:"save",name,body:input});
    setSaved(input);
  }
  async function submit() {
    if (busy || (!demo && retryIn)) return;
    notify("");
    if (!input.trim()) {
      request.current?.focus();
      return notify("Paste a request first.");
    }
    if (sample && input !== sample.source) return notify("Use the sample for this preview. Choose live analysis for your own request.");
    if (project?.source === input && project.demo === demo && hasReview) return navigate("Review");
    if (project && !window.confirm("Replace the current project and its recorded answers and brief edits?")) return;
    setFailed(false);
    const controller = new AbortController();
    try {
      let next = sample ?? example;
      if (!demo) {
        if (name && saved !== input) {
          setSaving(true);
          try { await saveRequest(); }
          catch { throw new Error("Could not save your request. Check your account and retry."); }
          finally { setSaving(false); }
        }
        setElapsed(0);
        setAnalysis(controller);
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]);
        const response = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({text: input}), signal });
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After"));
          if (Number.isSafeInteger(seconds) && seconds > 0) setRetryIn(seconds);
        }
        const result = await response.json().catch(() => { throw new Error("The analysis service returned an unreadable response."); });
        signal.throwIfAborted();
        if (!response.ok) throw new Error(result.error || "Analysis failed. Please try again.");
        next = liveProject(input,result);
      }
      setProject(next);
      setProjectId(crypto.randomUUID());
      setUndo(null);
      setManual(null);
      setStale(false);
      setSelected((openQuestions(next.pieces,{})[0] || next.pieces[0]).key);
      navigate("Review");
    } catch (error) {
      setFailed(true);
      if (controller.signal.aborted) notify("Analysis stopped.");
      else if (error instanceof Error && error.name === "TimeoutError") notify("Analysis timed out.");
      else if (error instanceof TypeError) notify("Could not connect to the analysis service.");
      else notify(error instanceof Error && error.name === "Error" ? error.message : "Could not verify the findings.");
    }
    finally { setAnalysis(null); }
  }
  function update(key: string, patch: Partial<Piece>) {
    if (!project) return;
    setUndo(project);
    setProject(current => current && ({...current, pieces: updatePieces(current.pieces,key,patch)}));
    setCopied("");
    if (manual !== null && ("priority" in patch || "question" in patch || "reply" in patch || "edit" in patch)) setStale(true);
    setFallback("");
    notify("");
  }
  const email = ["Subject: Questions about "+project?.title,"Hello,",
    "Could you clarify the following points so I can finalise the project scope?",
    questions(open),"Thank you."].join("\n\n");
  async function copy(kind: "email" | "questions" | "brief" | "checklist" | "all") {
    const exports = {
      email,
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
      notify({email:"Email copied.",brief:"Brief copied.", questions:"Open questions copied.", checklist:"Checklist copied.", all:"All sections copied."}[kind]);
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
      <button key={s} aria-current={!library && s === screen ? "page" : undefined} disabled={busy || (s === "Review" && !hasReview) || (!project && s !== "Request")} className={!library && s === screen ? "active" : ""} onClick={() => navigate(s)}>{s}</button>)}</nav>
    <div className="headerActions">
      <button className="outline themeToggle" aria-label="Dark mode" title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} onClick={()=>{
        document.documentElement.classList.toggle("dark",!dark);
        setDark(!dark);
      }}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {dark ? <>
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
          </> : <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>}
        </svg>
      </button>
      {name ? <button className="outline accountButton" aria-current={library ? "page" : undefined}
        disabled={busy} onClick={()=>setLibrary(true)}>My Projects</button> : null}
      <Account cloud={cloud} key={name} name={name} setName={next=>{if(next) forgetGuest(); setName(next);}} busy={busy}/>
    </div></header>
    <main tabIndex={-1} aria-label={library ? "Projects workspace" : screen} key={library ? "projects" : screen} className={library ? "body libraryPage" : "body"}>
    {!library && <>
    {screen === "Request" && <div className="intake">
      <section><h1>Every project<br/>has missing<br/><span className="accent">pieces.</span></h1>
        <p className="intro">Paste your client’s message. Review what’s unclear, then edit and export the brief.</p>
        <details className="outputSample">
          <summary>See an example brief</summary>
          <p><b>Confirmed scope</b> · Clinic website with a contact form</p>
          <p><b>Open decision</b> · Should appointments be confirmed instantly or by reception?</p>
          <p><b>Next step</b> · Ask who approves each booking before estimating the work.</p>
        </details>
        {!input && !busy && <button className="outline tryClinic" onClick={()=>{
          const clinic = examples.find(item=>item.title==="Clinic website");
          if (!clinic) return;
          setSample(clinic);
          setPrevious("");
          setInput(clinic.source);
          setFailed(false);
          notify("");
          requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(".intake .submit")?.focus());
        }}>Try the clinic example offline →</button>}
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
        {!demo && <details className="requestHints">
          <summary>Check your request</summary>
          <p>Include the expected deliverables, timing and who supplies the content. Leave unknown details open for review.</p>
          {input.trim() && <p>{/budget|cost|price|[$£€₹]/i.test(input) ? "Budget mentioned" : "Consider adding a budget range"} · {/deadline|by |launch|week|month|date/i.test(input) ? "Timing mentioned" : "Consider adding a target date"}</p>}
        </details>}
        <textarea id="request" ref={request} aria-describedby="privacy count" placeholder="Paste your client’s request here…" maxLength={10000} disabled={busy} value={input} onChange={e => {setInput(e.target.value); setFailed(false); notify("");}}/>
        <div id="count" className="count">{input.length >= 9500 && <strong>{10000-input.length} {input.length === 9999 ? "character" : "characters"} left · </strong>}{input.length.toLocaleString("en-US")} / 10,000</div>
        <div className="disclosure" id="privacy">{demo ? <>Offline preview · Uses prepared findings. <button type="button" className="link" onClick={() => {setSample(null); setFailed(false); if (input === sample.source) setInput(previous); notify("");}}>Use live analysis</button></> : <><strong>Remove sensitive details first.</strong> Live analysis sends your request to Groq (GPT-OSS).</>}</div>
        {!demo && /[\w.+-]+@[\w.-]+\.\w+|(?:\d[ ()+-]*){9,}|(?:password|api key|secret)\s*[:=]/i.test(input) &&
          <p role="alert" className="recovery">Possible private information detected. Remove contact details or credentials before saving or analysing.</p>}

        {name && !demo && <div className="saveRow">
          <span>Live requests, reviews and drafts save to {name}. Delete saved projects in My Projects.</span>
          <button type="button" className="link" disabled={busy || !input.trim() || saved===input} onClick={async()=>{
            setSaving(true);
            try { await saveRequest(); notify("Request saved."); }
            catch { notify("Could not save. Check your account and try again."); }
            finally { setSaving(false); }
          }}>{saved===input && saved ? "Saved" : "Save request"}</button>
        </div>}
        {analysis && <div className="analysisClock" aria-hidden="true"><b>Live analysis</b><span>{elapsed}s elapsed · 35s limit</span></div>}
        {busy && <progress className="fullwidth analysisProgress" aria-label={saving ? "Saving request" : "Analysing request"}/>}
        <p role="status" className="feedback" data-positive={busy || notice === "Request saved."}>
          {saving ? "Saving your request…" : analysis ? elapsed>=25 ? "Still waiting. If analysis times out, you can retry or create a manual draft." : elapsed>=10 ? "Waiting for Groq. Stopping keeps your request here." : "Checking the request for evidence and open questions…" : notice}
        </p>
        {failed && !demo && !busy && <p className="recovery">Your request is still here. Try again or start a draft using the original text.</p>}
        <button className="primary fullwidth submit" disabled={busy || (!demo && retryIn > 0)}>
          {analysis ? "Analysing request…" : !demo && retryIn ? `Retry in ${retryIn}s` : failed && !demo ? "Retry analysis" : "Find the missing pieces →"}
        </button>
        {analysis && <button type="button" className="outline" onClick={() => analysis.abort()}>Stop analysis</button>}
        {failed && !demo && <button type="button" className="outline" disabled={busy || !input.trim()} onClick={() => {
          if (project && !window.confirm("Replace your current project with a manual draft?")) return;
          setProjectId(crypto.randomUUID());
          setUndo(null);
          setProject({title:"Manual draft", source:input, overview:input, pieces:[], demo:false});
          setManual("Project brief — manual draft\n\nOriginal request\n" + input + "\n\nScope — To be confirmed\n\nClient questions\n");
          setStale(false);
          navigate("Brief");
        }}>Draft manually</button>}
        {guest && !demo && <div className="disclosure">
          {storageError ? <span role="alert">Tab storage unavailable. Copy your work before refreshing.</span> :
          canRestore && !remember ? <>
            <button type="button" className="link" disabled={busy} onClick={restoreGuest}>Restore guest draft</button>
            {" · "}<button type="button" className="link" onClick={forgetGuest}>Discard saved draft</button>
          </> : <label><input type="checkbox" checked={remember} onChange={e=>e.target.checked?setRemember(true):forgetGuest()}/> Keep draft after refresh in this tab</label>}
        </div>}
      </form>
    </div>}
    {screen === "Review" && project && hasReview && <Assembly project={project} answers={answers} selected={selected} changeFindings={(next,dismissed)=>{
      setUndo(project);
      setProject({...project,pieces:next,dismissed});
      if(manual!==null) setStale(true);
      setCopied("");
      setFallback("");
      notify("");
    }} select={key => {setSelected(key); notify("");}} update={update} copy={() => copy("questions")} brief={() => navigate("Brief")} notice={notice}/>}
    {screen === "Brief" && project && <>
      <div className="briefheading">
        <h1>Project brief</h1>
        {pieces.length ? <div className="briefProgress">
          <progress aria-label="Decisions covered" value={pieces.length-open.length} max={pieces.length}/>
          <span>{pieces.length-open.length} of {pieces.length} decisions covered</span>
          <b>{pieces.length ? readiness(open) : "No active decisions"}</b>
          <strong>{blockerProgress(open)}</strong>
          {open.length > 0 && <button className="link" onClick={() => { setSelected(open[0].key); navigate("Review"); }}>
            Review {open.length} open decision{open.length === 1 ? "" : "s"} →
          </button>}
        </div> : hasReview ? <p>All decisions dismissed. Restore or add work in Review.</p> : <p>Manual draft · Check the original request, add confirmed scope and list your open questions.</p>}
      </div>
      {!!open.length && <details className="clientEmail">
        <summary>{open.length} unresolved before export · Preview clarification email</summary>
        <pre>{email}</pre>
        <button className="outline" onClick={()=>copy("email")}>{copied==="email" ? "Email copied" : "Copy email"}</button>
      </details>}
      {!!pieces.length && <details className="assumptionNotes">
        <summary>Assumptions to confirm</summary>
        <label>Unverified notes for the brief
          <textarea className="answer" value={project.assumptions ?? ""} maxLength={2000}
            onChange={e=>{
              setProject({...project,assumptions:e.target.value});
              if(manual!==null) setStale(true);
              setCopied("");
              setFallback("");
              notify("");
            }}/>
        </label>
        <small>These notes stay separate from confirmed work. {manual!==null && "Rebuild the edited draft to include changes."}</small>
      </details>}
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
        if (briefHeadings.includes(line)) return <h2 key={i}>{line}</h2>;
        return <div key={i}>{line.split(/(To be confirmed)/g).map((part,j) => part === "To be confirmed" ? <mark key={j} className="active">{part}</mark> : part)}</div>;
      })}</article>
      {!preview && <textarea id="brief" ref={editor} value={manual ?? draft} onChange={e => {setManual(e.target.value); setCopied(""); setFallback(""); notify("");}}/>}</div>
      <div className="actions flex briefactions"><span role="status">{notice || (stale ? "Review changed. Preview and exports use the current review until you rebuild your edited draft." : "")}</span>
      <div>{hasReview && <button className="outline" onClick={regenerate}>Rebuild from review</button>}<button className="primary" onClick={() => copy("brief")}>{copied === "brief" ? "Brief copied" : "Copy brief ↗"}</button></div></div>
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
            </ul> : <p>{eligible.length ? "Select a confirmed deliverable to add it here." : "Review the scope to confirm your first deliverable."}</p>}
          </div>
        </div></div>}
        <div className="exportActions">
          <button className="outline" disabled={!list} onClick={() => copy("checklist")}>{copied === "checklist" ? "Checklist copied" : "Copy checklist"}</button>
          <button className="primary" onClick={() => copy("all")}>{copied === "all" ? "All sections copied" : "Copy everything"}</button>
        </div>
      </section>}
    </>}
    {fallback && <textarea className="answer" aria-label="Copy manually" readOnly value={fallback} onFocus={e => e.target.select()}/>}
    {(screen==="Brief" || (screen==="Review" && undo)) && <div className="projectTools" role="group" aria-label="Document actions">
      {undo && <button className="outline" onClick={()=>{
        setProject(undo);
        setUndo(null);
        setStale(manual!==null);
        setFallback("");
        setCopied("");
        notify("Last review edit undone.");
      }}>Undo review edit</button>}
      {screen === "Brief" && <>
        <button className="outline" onClick={() => window.print()}>Print / Save PDF</button>
        <button className="outline" onClick={async()=>{
          try { await downloadDocx(draft); }
          catch { notify("Word export failed. Try again or copy the brief."); }
        }}>Download for Word (.docx)</button>
      </>}
    </div>}
    </>}
    {name && library && <section className="accountPanel library" aria-label="My projects">
      <LibraryTitle/>
      <div className="libraryBar">
        <span>Active projects save automatically. Save examples manually.</span>
        {project && <button className="outline" onClick={checkpoint}>Save current version</button>}
      </div>
      <LibraryFilters label="Search projects" value={search} onSearch={setSearch}>
        <label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}><option>Active</option><option>Archived</option><option>History</option></select></label>
      </LibraryFilters>
      <label className="projectSort">Sort by<select value={sort} onChange={event=>setSort(event.target.value)}>
        <option>Last updated</option><option>Name</option><option>Readiness</option>
      </select></label>
      <p aria-live="polite">{saveNotice}</p>
      {!visible.length && <div className="libraryEmpty">
        <b>{search ? "No matching projects" : filter==="Archived" ? "No archived projects" : "No saved projects yet"}</b>
        {search ? <button className="link" onClick={()=>setSearch("")}>Clear search</button> :
          filter==="Archived" ? <p>Projects you archive appear here. Restore them whenever you need them.</p> :
          <><p>Analyse a request or save an example to see it here.</p>
            <button className="outline" onClick={() => navigate("Request")}>Go to request →</button></>}
      </div>}
      {visible.map(version => <article className="paper projectSheet" key={version.revision}>
        <div className="libraryRow">
          <h3 className="mono">{version.project.title}</h3>
          <span className="projectStatus" data-ready={version.status==="Ready for review"}>{version.status==="1 open decisions" ? "1 open decision" : version.status}</span>
        </div>
        <small>{version.project.demo ? "Example" : "Client request"} · <SavedTime created={version.created}/></small>
        <VersionProgress version={version} versions={filter==="History" ? [version] : versions}/>
        <p>{version.project.source}</p>
        <div className="libraryActions">
        <button className="primary" onClick={() => {
          if ((project || input.trim()) && !confirm("Replace the current workspace with this saved version?")) return;
          setProject(version.project);
          setProjectId(version.id);
          setUndo(null);
          setInput(version.project.source);
          setSample(version.project.demo ? version.project : null);
          setManual(version.manual);
          setStale(version.stale);
          setSelected(version.project.pieces[0]?.key ?? "");
          setPrevious("");
          setFailed(false);
          navigate("Brief");
        }}><ActionIcon action="resume"/>Resume</button>
        {filter!=="History" && <>
          <button className="outline" onClick={()=>{
            setRenameId(version.id);
            setTitleInput(version.project.title);
            setRenameError("");
            renameDialog.current?.showModal();
            requestAnimationFrame(()=>renameDialog.current?.querySelector("input")?.select());
          }}><ActionIcon action="rename"/>Rename</button>
          <button className="outline" onClick={()=>save({...titledVersion(version,version.project.title+" copy"),id:crypto.randomUUID(),archived:false})}><ActionIcon action="duplicate"/>Duplicate</button>
          <button className="outline" onClick={()=>save({...version,revision:crypto.randomUUID(),created:Date.now(),archived:!version.archived})}><ActionIcon action="archive"/>{version.archived ? "Unarchive" : "Archive"}</button>
        </>}
        {project && <button className="outline compareAction" onClick={() => {
          navigate("Brief");
          setComparison(version);
          requestAnimationFrame(()=>document.querySelector(".comparison")?.scrollIntoView({block:"start"}));
        }}><ActionIcon action="compare"/>Compare with current</button>}
        <button className="outline deleteProject" onClick={()=>{
          setTarget(latest.find(item=>item.id===version.id) ?? version);
          setDeleteError("");
          deleteDialog.current?.showModal();
        }}><ActionIcon action="delete"/>Delete</button>
        </div>
      </article>)}
      <dialog ref={deleteDialog} className="accountPanel renameDialog" aria-labelledby="deleteTitle"
        onCancel={event=>{if (deleting) event.preventDefault();}} onClose={()=>setTarget(null)}>
        <h2 id="deleteTitle">Delete project?</h2>
        <p>This permanently deletes <strong>{target?.project.title}</strong> and all its saved versions.
          {target?.id===projectId && " This also closes the current draft and discards unsaved edits."}</p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="renameActions">
          <button className="outline" disabled={deleting} onClick={()=>deleteDialog.current?.close()}>Cancel</button>
          <button className="primary destructive" disabled={deleting} onClick={async()=>{
            if (!target || deleting) return;
            setDeleting(true);
            try {
              await removeProject(target.id);
              if (comparison?.id===target.id) setComparison(null);
              if (target.id===projectId) {
                if (input===project?.source) { setInput(""); setSample(null); }
                setProject(null);
                setProjectId("");
                setManual(null);
                setStale(false);
                setUndo(null);
                setScreen("Request");
                setComparison(null);
                setPreview(false);
                setFallback("");
                setCopied("");
                notify("");
              }
              deleteDialog.current?.close();
            } catch { setDeleteError("Could not delete the project. Please retry."); }
            finally { setDeleting(false); }
          }}>{deleting ? "Deleting…" : "Delete project"}</button>
        </div>
      </dialog>
      <dialog className="accountPanel renameDialog" ref={renameDialog} aria-labelledby="renameTitle"
        onCancel={event=>{if (renaming) event.preventDefault();}}>
        <form onSubmit={async event=>{
          event.preventDefault();
          const title = titleInput.trim();
          const savedVersion = latest.find(item=>item.id===renameId);
          if (!savedVersion || renaming) return;
          if (!title) return setRenameError("Enter a project name.");
          if (title===savedVersion.project.title) return renameDialog.current?.close();
          const current = snapshot?.id===renameId ? snapshot : null;
          const renamed = titledVersion({...savedVersion,...current,archived:savedVersion.archived},title);
          setRenaming(true);
          const success = await save(renamed,true);
          setRenaming(false);
          if (!success) return setRenameError("Could not save this name. Check your connection and try again.");
          if (current) {
            setProject(renamed.project);
            setUndo(previous=>previous && {...previous,title});
          }
          setSearch("");
          renameDialog.current?.close();
        }}>
          <h2 id="renameTitle">Rename project</h2>
          <label>Project name<input value={titleInput} disabled={renaming} onChange={event=>{
            setTitleInput(event.target.value);
            setRenameError("");
          }}/></label>
          {renameError && <p role="alert">{renameError}</p>}
          <div className="renameActions">
            <button type="button" className="outline" disabled={renaming} onClick={()=>renameDialog.current?.close()}>Cancel</button>
            <button className="primary" disabled={renaming}>{renaming ? "Saving…" : "Save name"}</button>
          </div>
        </form>
      </dialog>
    </section>}
    {!library && comparison && <section className="comparison" aria-labelledby="comparisonTitle">
      <div className="comparisonHeading">
        <div>
          <h2 id="comparisonTitle">Brief comparison</h2>
          <small>Saved version · <SavedTime created={comparison.created}/></small>
        </div>
        <button className="outline" onClick={() => {
          setComparison(null);
          document.querySelector<HTMLButtonElement>(".briefModes [aria-pressed=true]")?.focus();
        }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg>
          Close comparison
        </button>
      </div>
      {project && <ScopeChanges before={comparison} after={project} draft={draft}/>}
      {[comparison.draft, draft].map((value, side) => <article key={side}>
        <h2>{side ? "Current brief" : "Saved brief"}</h2>
        {value.split("\n").map((line, i) => <div key={i}>
          {(side ? comparison.draft : draft).split("\n").includes(line) ? line : <mark>{side ? "+ " : "− "}{line}</mark>}
        </div>)}
      </article>)}
    </section>}
    {!library && project && <button className="primary resetProject" disabled={busy} onClick={() => {
      if (window.confirm("Discard this request, answers and edits and start a new project?")) { if(guest && remember) forgetGuest(); reset(); }
    }}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 2v14M2 9h14"/></svg>
      Start new project
    </button>}
    </main><footer className="footer"><span>{name ? saveNotice || "Live projects autosave to your account." : storageError ? "Guest mode · Copy your draft before leaving." : remember && !demo ? "Guest mode · Saved in this tab." : "Guest mode · No sign-in needed. Refreshing clears this session."}</span><div className="dots" aria-hidden="true">{pieces.map(p => <span key={p.key} className={answers[p.key] ? "answered" : p.type === "confirmed" ? "full" : ""}/>)}</div>
      <span className="mono" aria-live="polite">{project ? "DRAFT · " + open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span>
    </footer>
  </div>;
}

function VersionProgress({version,versions}:{version:Snapshot;versions:Snapshot[]}) {
  const {total,covered,blockers}=projectProgress(version.project);
  const history=versions.filter(item=>item.id===version.id && item.created<=version.created);
  return <>
    {!!total && <div className="versionProgress">
      <progress value={covered} max={total} aria-label="Decisions covered"/>
      {covered}/{total} covered · {blockers} estimation blocker{blockers===1 ? "" : "s"}
    </div>}
    {history.length>1 && <details><summary>Revision timeline ({history.length})</summary>
      <ol>{history.map((item,index)=>{
        const previous=history[index+1];
        const change = !previous ? "First save" :
          previous.archived!==item.archived ? (item.archived ? "Archived" : "Restored") :
          previous.project.title!==item.project.title ? "Renamed" :
          previous.draft!==item.draft ? "Brief updated" : "Version saved";
        return <li key={item.revision}><SavedTime created={item.created}/> · {change} · {item.status}</li>;
      })}</ol>
    </details>}
  </>;
}

function ScopeChanges({before,after,draft}:{before:Snapshot;after:Project;draft:string}) {
  const previous=new Map(before.project.pieces.map(p=>[p.key,p]));
  const currentIds=new Set(after.pieces.map(p=>p.key));
  const wording=(p:Piece)=>p.reply?.text || p.edit || p.statement || p.question || p.name;
  const changes=after.pieces.flatMap(p=>{
    const prior=previous.get(p.key);
    if(!prior) return ["Added · "+p.name];
    if(wording(prior)!==wording(p) || prior.type!==p.type || prior.reply?.reviewed!==p.reply?.reviewed ||
      prior.question!==p.question || prior.conflict!==p.conflict)
      return ["Modified · "+p.name+" · "+wording(prior)+" → "+wording(p)];
    return [];
  });
  for(const p of before.project.pieces) if(!currentIds.has(p.key)) changes.push("Removed · "+p.name);
  const initial = new Set(before.project.pieces.map(candidate).filter(Boolean));
  const current = new Set(after.pieces.map(candidate).filter(Boolean));
  const added = [...current].filter(item=>!initial.has(item));
  const removed = [...initial].filter(item=>!current.has(item));
  const original = new Set(before.draft.split("\n"));
  const proposals = draft.split("\n").filter(line=>!original.has(line) &&
    /\b(add|include|also|integrate|build|implement|support|enable|extra|additional|must)\b/i.test(line) &&
    !line.includes("?") && !line.includes("To be confirmed"));
  return <div className="scopeChanges"><b>Scope check against {before.project.title}</b>
    {!!(added.length || removed.length || proposals.length) && <p className="scopeNotice">
      Review the estimate · {added.length} added · {removed.length} removed · {proposals.length} lines to check
    </p>}
    {changes.map((change,i)=><p key={i}>{change}</p>)}
    {added.map(item=><p key={item}>New deliverable to estimate · {item}</p>)}
    {removed.map(item=><p key={item}>No longer eligible · {item}</p>)}
    {proposals.map((line,index)=><p key={index}>Possible extra work · {line}</p>)}
    {!changes.length && !added.length && !removed.length && !proposals.length && <p>No additional work detected. Check the wording below.</p>}
  </div>;
}
