"use client";

import { ActionMark } from "./ActionMark";
import { DeskArt } from "./DeskArt";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfirmation } from "./Confirmation";
import Account, { AccountError, accountAction } from "./Account";
import { ActionIcon, FolderArt, LibraryFilters, LibraryTitle, SavedTime } from "./Library";
import Assembly from "./Assembly";
import { clarificationDocument, partialProject } from "./project";
import { updatePieces, Piece, candidate, checklist, openQuestions, Project, compose, example, examples, liveProject, questions, projectProgress, readiness, blockerProgress, priorities } from "./project";

const guestKey="briefready.guest.v1";
function clearGuest() {
  try { sessionStorage.removeItem(guestKey); } catch { /* storage disabled */ }
}
type Screen = "Request" | "Review" | "Brief";
type Snapshot = { id:string; revision:string; archived:boolean; created:number; project: Project; manual: string | null; stale: boolean; draft: string; status: string };

type Work = Pick<Snapshot,"project"|"manual"|"stale">;

function sameWork(a:Work | undefined,b:Work) {
  return !!a && a.manual===b.manual && a.stale===b.stale &&
    (a.project===b.project || JSON.stringify(a.project)===JSON.stringify(b.project));
}

// Newest first. Preserve deliberate reversions (A → B → A) and archive events.
function distinctHistory(versions:Snapshot[]) {
  const previous=new Map<string,Snapshot>();
  return versions.filter(version=>{
    const newer=previous.get(version.id);
    previous.set(version.id,version);
    return !newer || newer.archived!==version.archived || newer.draft!==version.draft ||
      newer.status!==version.status || !sameWork(newer,version);
  });
}

function titledVersion(version:Snapshot, title:string) {
  const project = {...version.project,title};
  const replies = Object.fromEntries(project.pieces.flatMap(piece =>
    piece.reply?.reviewed ? [[piece.key,piece.reply.text]] : []));
  return {...version,project,draft:version.stale ? compose(project,replies) : version.manual ?? compose(project,replies),
    revision:crypto.randomUUID(),created:Date.now()};
}

const briefHeadings = ["Exclusions","Client responsibilities","Dependencies","Assumptions to confirm","Project overview","Original request","Confirmed scope","Confirmed constraints","Client answers","Open decisions and client questions","Client questions"];

async function downloadDocx(text:string,filename="BriefReady.docx") {
  const {Document,Paragraph,HeadingLevel,Packer,Footer,PageNumber,TextRun,AlignmentType} = await import("docx");
  const lines = text.split("\n");
  const children = lines.flatMap((line,index)=>{
    if (!line.trim()) return [];
    const section = briefHeadings.includes(line) || line==="Estimation readiness" || line==="Outside the current estimate";
    const heading = index===0 ? HeadingLevel.TITLE : section ? HeadingLevel.HEADING_1 :
      priorities.some(label=>label===line) ? HeadingLevel.HEADING_2 : undefined;
    return new Paragraph({children:[new TextRun({text:line, font:heading ? "Calibri" : "Georgia", color:heading ? "254C3C" : "23372E", size:index===0 ? 36 : heading ? 26 : 22, bold:!!heading})], heading, keepNext:!!heading || (/^(?:• |\d+\. )/.test(line) && !!lines[index+1]?.trim()), keepLines:line.length<350, widowControl:true,
      ...(section ? {shading:{fill:"EDF3ED"}} : {}),
      indent:{left:section?100:line.startsWith("  ")?320:0},
      spacing:{before:section ? 260 : index && !lines[index-1].trim() ? 140 : 0, after:line.startsWith("Your answer")?300:100, line:300}});
  });
  const footer = new Footer({children:[new Paragraph({
    alignment:AlignmentType.RIGHT,
    children:[new TextRun({children:["BriefReady   /   ", PageNumber.CURRENT],size:18,color:"53675D"})]
  })]});
  const blob = await Packer.toBlob(new Document({sections:[{properties:{page:{margin:{top:1080,bottom:1080,left:1200,right:1200}}},children,footers:{default:footer}}]}));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export default function Workspace({ cloud, initialDemo, children }: { children:React.ReactNode; cloud:boolean; initialDemo: boolean }) {
  const [dark,setDark] = useState(false);
  const [session, setSession] = useState(0);
  const [versions, setVersions] = useState<Snapshot[]>([]);
  const [name,setName] = useState<string|null>(null);
  const [guest,setGuest] = useState(false);
  const [sync,setSync] = useState("");
  const [expired,setExpired] = useState(false);
  const [loadError,setLoadError] = useState(false);
  const [reload,setReload] = useState(0);
  const [failedVersion,setFailedVersion] = useState<Snapshot|null>(null);
  const [offline,setOffline] = useState(false);
  useEffect(()=>{
    function connection() { setOffline(!navigator.onLine); }
    connection();
    window.addEventListener("offline",connection);
    window.addEventListener("online",connection);
    return ()=>{
      window.removeEventListener("offline",connection);
      window.removeEventListener("online",connection);
    };
  },[]);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/account",{signal:controller.signal}).then(r=>{if(!r.ok) throw new Error(); return r.json();}).then(data=>{
      if(controller.signal.aborted) return;
      if(data.name===null) setLoadError(false);
      setName(current=>current ?? data.name);
      setGuest(data.name===null);
    }).catch(()=>{if (!controller.signal.aborted) setLoadError(true);});
    return ()=>controller.abort();
  },[reload]);
  useEffect(()=>{
    if (!name) return;
    const controller = new AbortController();
    fetch("/api/account?versions=1",{signal:controller.signal}).then(response=>{if(response.status===401) return {name:null}; if(!response.ok) throw new Error(); return response.json();}).then(data=>{
      if (controller.signal.aborted) return;
      if (data.name!==name) { setExpired(true); return; }
      setExpired(false);
      setLoadError(false);
      setVersions(current=>[...current,...data.versions.filter((item:Snapshot)=>!current.some(v=>v.revision===item.revision))]);
    }).catch(()=>{if (!controller.signal.aborted) setLoadError(true);});
    return ()=>controller.abort();
  },[name,reload]);
  const save = useCallback((version:Snapshot, confirmFirst=false)=>{
    if (!name || pending.current || expired) return Promise.resolve(false);
    pending.current++;
    setSync("Saving version…");
    const result = queue.current.then(async()=>{
      await accountAction({action:"version",name,version});
      setVersions(current=>[version,...current.filter(item=>item.revision!==version.revision)]);
      setFailedVersion(null);
      if (pending.current===1) setSync("Version saved");
      return true;
    }).catch(error=>{
      if (error instanceof AccountError && error.status===401) setExpired(true);
      if (!confirmFirst) setFailedVersion(version);
      setSync(confirmFirst ? "Rename failed. Retry from My Projects." :
        error instanceof AccountError && error.status===409 ? "Save failed. This project was deleted. Save a new copy." :
        "Save failed. Your changes are still in this tab.");
      return false;
    })
      .finally(()=>{pending.current--;});
    queue.current = result.then(()=>{});
    return result;
  },[name,expired]);
  async function removeProject(id:string) {
    await queue.current;
    await accountAction({action:"deleteProject",name,id});
    setVersions(current=>current.filter(version=>version.id!==id));
    setSync("Project deleted.");
  }
  return <ProjectSession dark={dark} setDark={setDark} offline={offline} expired={expired} expire={()=>setExpired(true)}
    failedVersion={failedVersion} loadError={loadError} reloadAccount={()=>{setLoadError(false);setReload(value=>value+1)}}
    dashboard={children} guest={guest && !name} cloud={cloud} key={session} name={name} setName={setName} sync={sync} versions={versions} save={save} removeProject={removeProject} initialDemo={initialDemo && session === 0} reset={() => setSession(session + 1)}/>;
}

function ProjectSession({ dark, setDark, offline, expired, expire, failedVersion, loadError, reloadAccount, dashboard, guest, cloud, initialDemo, reset, versions, save, name, setName, sync, removeProject }: {
  dark:boolean; setDark:(value:boolean)=>void;
  offline:boolean; expired:boolean; expire:()=>void; failedVersion:Snapshot|null;
  loadError:boolean; reloadAccount:()=>void;
  dashboard:React.ReactNode;
  removeProject:(id:string)=>Promise<void>;
  guest:boolean; cloud:boolean; name:string|null; setName:(name:string|null)=>void; sync:string;
  initialDemo: boolean; reset: () => void; versions: Snapshot[]; save: (snapshot: Snapshot, confirmFirst?:boolean) => Promise<boolean>;
}) {
  const { ask, confirmation } = useConfirmation();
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
  const [historyId,setHistoryId] = useState("");
  const [filter,setFilter] = useState("Active");
  const [edits,setEdits] = useState<Project[]>([]);
  const undo=edits.at(-1);
  function setUndo(previous:Project|null) {
    setEdits(stack=>previous ? [...stack.slice(-19),previous] : []);
  }

  const [saved,setSaved] = useState("");
  const [screen, setScreen] = useState<Screen>(initialDemo ? "Review" : "Request");
  const [reviewTipDismissed, setReviewTipDismissed] = useState(false);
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
  const retryUntil = useRef(0);
  const [retryIn, setRetryIn] = useState(0);
  const busy = saving || !!analysis;
  useEffect(() => {
    if (!retryIn) return;
    const timer = setTimeout(() => setRetryIn(Math.max(0, Math.ceil((retryUntil.current - Date.now()) / 1000))), 1000);
    return () => clearTimeout(timer);
  }, [retryIn]);
  const [manual, setManual] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [backup,setBackup] = useState<{id:string;text:string}|null>(null);
  const [requestError,setRequestError] = useState(false);
  const [recovery,setRecovery] = useState("");
  const [exporting,setExporting] = useState(false);
  const exportDialog = useRef<HTMLDialogElement>(null);
  const pendingExport = useRef<(()=>void)|null>(null);
  const submitting = useRef(false);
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
  async function restoreGuest() {
    try {
      const data=JSON.parse(sessionStorage.getItem(guestKey) ?? "null");
      if(!data || typeof data.input!=="string" || data.input.length>10000 ||
         (data.manual!==null && typeof data.manual!=="string") ||
         !["Request","Review","Brief"].includes(data.screen) ||
         (!data.project && data.screen!=="Request") ||
         (data.project && (data.project.demo || typeof data.project.source!=="string" ||
           !Array.isArray(data.project.pieces) || !data.project.pieces.every((p:Piece)=>p && typeof p.name==="string" && Array.isArray(p.evidence)))))
        throw Error();
      if((input || project) && !await ask({title:"Restore guest draft?", message:"The saved draft will replace your current work in this tab. Unsaved changes will be lost.", action:"Restore draft", destructive:true})) return;
      setInput(data.input); setProject(data.project); setManual(data.manual);
      setEdits([]);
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
  const history = useMemo(()=>distinctHistory(versions),[versions]);
  const latest = useMemo(()=>{
    const seen = new Set<string>();
    return versions.filter(version=>{
      if (seen.has(version.id)) return false;
      seen.add(version.id);
      return true;
    });
  },[versions]);
  const active = latest.find(version=>version.id===projectId);
  const inHistory=filter==="History";
  const revisionsByProject=useMemo(()=>{
    const groups=new Map<string,Snapshot[]>();
    for(const version of history) {
      const group=groups.get(version.id) ?? [];
      group.push(version);
      groups.set(version.id,group);
    }
    return groups;
  },[history]);
  const visible = (inHistory ? history : latest).filter(version=>{
    if(inHistory && historyId && version.id!==historyId) return false;
    if (filter!=="History" && version.archived!==(filter==="Archived")) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    const {title,source,pieces} = version.project;
    return [title,source,version.draft,...pieces.flatMap(p=>[p.name,p.question,p.reply?.text])]
      .some(value=>value?.toLowerCase().includes(query));
  });
  if (sort==="Last updated") visible.sort((a,b)=>b.created-a.created);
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
  // Reading an older revision must not promote it to the latest version.
  const [opened,setOpened] = useState<Snapshot|null>(null);
  const edited = !!snapshot && !sameWork(active,snapshot) &&
    !(opened && opened.id===projectId && sameWork(opened,snapshot));
  const saveWork = useCallback(async (version:Snapshot)=>{
    if (await save(version)) setOpened(current=>current===opened ? null : current);
  },[save,opened]);
  const checkpoint = useCallback(()=>{
    if (!snapshot || !edited) return;
    const id = snapshot.id || crypto.randomUUID();
    setProjectId(id);
    void saveWork({...snapshot,id,revision:crypto.randomUUID(),created:Date.now()});
  },[snapshot,saveWork,edited]);
  const dirty = !!(name && edited && !snapshot?.project.demo && !active?.archived);
  useEffect(()=>{
    if (!dirty || renaming || deleting || offline || expired || failedVersion || sync.startsWith("Saving")) return;
    const timer = setTimeout(checkpoint,900);
    return ()=>clearTimeout(timer);
  },[dirty,checkpoint,renaming,deleting,offline,expired,failedVersion,sync]);
  const syncing = sync.startsWith("Saving");
  const requestChanged = !!input.trim() && input!==saved && input!==project?.source && !demo;
  const unsaved = !!(syncing || failedVersion || requestChanged || edited || (demo && sample?.source!==input));
  const saveNotice = syncing || failedVersion ? sync : !project && !library ? "" : dirty ? "Unsaved changes" :
    active?.archived ? "Archived · Autosave paused" : edited && demo ? "Example · Save manually" : sync;
  const [dismissedSave,setDismissedSave] = useState<string>();
  const savedRevision = sync==="Version saved" ? versions[0]?.revision : undefined;
  useEffect(()=>{
    if (!savedRevision) return;
    const timer=setTimeout(()=>setDismissedSave(savedRevision),3000);
    return ()=>clearTimeout(timer);
  },[savedRevision]);
  const showSaved = savedRevision && savedRevision!==dismissedSave && !dirty &&
    (library || active?.revision===savedRevision);
  const requestFailed = requestError && requestChanged && !library && screen==="Request";
  const warning = offline || expired || loadError || !!failedVersion || requestFailed;
  const barText = syncing || failedVersion ? sync : requestFailed ? "Save failed. Retry Save request." :
    showSaved && !warning ? "Version saved" : "";
  const intentionalExit=useRef(false);
  const warnOnExit = unsaved && !(guest && remember && !storageError && !demo && !project?.demo);
  useEffect(()=>{
    if (!warnOnExit) return;
    const warn = (event:BeforeUnloadEvent)=>{if(!intentionalExit.current) event.preventDefault();};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[warnOnExit]);

  function navigate(next: Screen, decisionKey?: string) {
    if (decisionKey) setSelected(decisionKey);
    setLibrary(false);
    setComparison(null);
    notify("");
    setFallback("");
    setScreen(next);
    requestAnimationFrame(()=>{
      const inspector = decisionKey && document.getElementById("inspector");
      if (inspector) {
        inspector.focus({preventScroll:true});
        inspector.scrollIntoView({block:"start"});
        return;
      }
      document.querySelector<HTMLElement>("main")?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"instant"});
    });
    setPreview(false);
    setCopied("");
  }
  async function saveRequest() {
    if (!name || !input.trim() || saved===input) return;
    setRequestError(false);
    try { await accountAction({action:"save",name,body:input}); }
    catch (error) {
      setRequestError(true);
      if (error instanceof AccountError && error.status===401) expire();
      throw error;
    }
    setSaved(input);
  }
  async function submit() {
    if (submitting.current || busy || (!demo && (retryIn || offline || expired))) return;
    notify("");
    if (!input.trim()) {
      request.current?.focus();
      return notify("Paste a request first.");
    }
    if (sample && input !== sample.source) return notify("Use the sample for this preview. Choose live analysis for your own request.");
    if (project?.source === input && project.demo === demo && hasReview && !project.pieces.some(p=>p.key.startsWith("local-"))) return navigate("Review");
    if (project && !await ask({title:"Replace current project?", message:unsaved ? "If analysis succeeds, you’ll lose unsaved answers and brief edits." : "The new analysis will replace this project in your workspace. Saved versions will remain available.", action:"Replace project", destructive:unsaved})) return;
    submitting.current = true;
    setFailed(false);
    setRecovery("");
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
        if (response.status===401 && name) expire();
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After"));
          if (Number.isSafeInteger(seconds) && seconds > 0) {
            retryUntil.current = Date.now() + seconds * 1000;
            setRetryIn(seconds);
          }
        }
        const result = await response.json().catch(() => { throw new Error("The analysis service returned an unreadable response."); });
        signal.throwIfAborted();
        if (!response.ok) {
          setRecovery(response.status===429 ? "The service is busy. Wait for the retry window or start a manual draft now." :
            response.status===400 || response.status===422 ? "Check the project description and include the work you need before retrying." :
            response.status===504 ? "The service took too long. Try a shorter request or start a manual draft." :
            "The analysis service could not complete this request. Retry or start a manual draft.");
          throw new Error(result.error || "Analysis failed. Please try again.");
        }
        try { next = liveProject(input,result); }
        catch(error) {
          setRecovery("Check the request and retry, or start a manual draft without these findings.");
          if(error instanceof Error && error.name==="Error") throw error;
          throw new Error("Could not verify the findings.");
        }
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
      if (controller.signal.aborted) setRecovery("You stopped analysis. Try again whenever you’re ready.");
      else if (error instanceof TypeError) setRecovery("Check your connection and retry, or work on a manual draft.");
      else if (error instanceof Error && error.name==="TimeoutError") setRecovery("Try a shorter request or use a manual draft.");
      else if (error instanceof Error && /unreadable|verify/.test(error.message)) setRecovery("The response could not be verified. Retry before relying on these findings.");
      if (controller.signal.aborted) notify("Analysis stopped.");
      else if (error instanceof Error && error.name === "TimeoutError") notify("Analysis timed out.");
      else if (error instanceof TypeError) notify("Could not connect to the analysis service.");
      else notify(error instanceof Error && error.name === "Error" ? error.message : "Could not verify the findings.");
    }
    finally { submitting.current=false; setAnalysis(null); }
  }
  function update(key: string, patch: Partial<Piece>) {
    if (!project) return;
    if(Object.keys(patch).some(field=>!["answerDraft","findingDraft"].includes(field))) setUndo(project);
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
      if (kind === "brief" && !preview && !stale) {
        editor.current?.focus();
        editor.current?.select();
      } else setFallback(value);
      notify("Clipboard unavailable. Select the text and copy manually.");
    }
  }
  function requestExport(action:()=>void) {
    if (!stale) return action();
    pendingExport.current=action;
    exportDialog.current?.showModal();
  }
  async function regenerate() {
    if (manual !== null && !await ask({title:"Rebuild brief?", message:"The latest review will replace your manual edits. You can restore the previous edits while this project stays open.", action:"Rebuild brief"})) return;
    if (manual!==null) setBackup({id:projectId,text:manual});
    setManual(null);
    setFallback("");
    setCopied("");
    setStale(false);
    notify("Brief regenerated.");
  }
  function changeTheme(next:boolean) {
    document.documentElement.classList.toggle("dark",next);
    setDark(next);
  }
  const newProject = <button className={library ? "primary newProject" : "primary resetProject"} disabled={busy} onClick={async () => {
      if ((!library || unsaved) && !await ask({
        title:"Start a new project?",
        message:unsaved ? "You’ll lose unsaved changes to this request, review and brief. Cancel to keep working." : "This will clear your workspace. Saved projects will stay in My Projects.",
        action:unsaved ? "Discard and start new" : "Start new project", destructive:unsaved
      })) return;
      if(guest && remember) forgetGuest();
      reset();
    }}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 2v14M2 9h14"/></svg>
      {library ? "New Project" : "Start new project"}
    </button>;
  return <div className="briefready">
    {confirmation}
    <header><div className="brand"><svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="17" y="1" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="1" y="17" width="13" height="13" rx="2" fill="#253E34"/>
      <rect x="18" y="18" width="11" height="11" rx="2" fill="none" stroke="#253E34" strokeWidth="2" strokeDasharray="3 2"/>
    </svg>briefready.</div>
    <nav className="nav" aria-label="Project workflow">{(["Request","Review","Brief"] as const).map(s =>
      <button key={s} aria-current={!library && s === screen ? "page" : undefined} disabled={busy || (s === "Review" && !hasReview) || (!project && s !== "Request")} className={!library && s === screen ? "active" : ""} onClick={() => navigate(s)}>{s}</button>)}</nav>
    <div className="headerActions">
      <button className="outline themeToggle" aria-label="Dark mode" title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} onClick={()=>changeTheme(!dark)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {dark ? <>
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
          </> : <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>}
        </svg>
      </button>
      {name ? <button className="outline accountButton" aria-current={library ? "page" : undefined}
        disabled={busy} onClick={()=>setLibrary(true)}>My Projects</button> : null}
      <Account dark={dark} changeTheme={changeTheme} openProjects={()=>setLibrary(true)} unsaved={unsaved} onExit={()=>{intentionalExit.current=true; window.location.replace("/");}} cloud={cloud} key={name} name={name} setName={next=>{if(next) forgetGuest(); setName(next);}} busy={busy}/>
    </div></header>
    <main tabIndex={-1} aria-label={library ? "Projects workspace" : screen} key={library ? "projects" : screen} className={library ? "body libraryPage" : "body"}>
    {(warning || barText) &&
      <section className="syncBar" aria-label="Workspace status" data-warning={warning}>
        {offline && <b role="alert">Offline · Work in this tab. Reconnect to run live analysis or save to your account.</b>}
        {expired && <div role="alert">Session expired. Keep this tab open. <a href="/" target="_blank" rel="noopener noreferrer">Sign in again in a new tab</a> as {name}, then return here.</div>}
        {loadError && <span role="alert">Could not load your account or projects. Check the connection.</span>}
        {(expired || loadError) && <button className="outline" disabled={offline} onClick={reloadAccount}>Reconnect account</button>}
        {barText && <span aria-live="polite">{barText}</span>}
        {failedVersion && !expired && <button className="outline" disabled={syncing || offline} onClick={()=>{
          if(sync.includes("deleted")) {
            const id=crypto.randomUUID();
            if(snapshot?.id===failedVersion.id) setProjectId(id);
            void saveWork({...failedVersion,id,revision:crypto.randomUUID(),created:Date.now()});
          } else void saveWork(failedVersion);
        }}>{sync.includes("deleted") ? "Save as new copy" : "Retry save"}</button>}
      </section>}
    {!library && <>
    {screen === "Request" && <div className="intake">
      <section><h1>Every project<br/>has missing<br/><span className="accent">pieces.</span></h1>
        <p className="intro">Paste a client request or try the example. Review the open questions, then edit and export your brief.</p>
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
        }}><ActionMark kind="puzzle"/>Try the clinic example offline</button>}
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
        <textarea id="request" ref={request} aria-describedby="privacy count" placeholder="Paste your client’s request here…" maxLength={10000} disabled={busy} value={input} onChange={e => {setInput(e.target.value); setRetryIn(0); setRequestError(false); setFailed(false); notify("");}}/>
        <div id="count" className="count">{input.length >= 9500 && <strong>{10000-input.length} {input.length === 9999 ? "character" : "characters"} left · </strong>}{input.length.toLocaleString("en-US")} / 10,000</div>
        <div className="disclosure" id="privacy">{demo ? <>Offline preview · Uses prepared findings. <button type="button" className="link" onClick={() => {setSample(null); setFailed(false); if (input === sample.source) setInput(previous); notify("");}}>Use live analysis</button></> : <><strong>Remove sensitive details first.</strong> Live analysis sends your request to Groq (GPT-OSS).</>}</div>
        {!demo && /[\w.+-]+@[\w.-]+\.\w+|(?:\d[ ()+-]*){9,}|(?:password|api key|secret)\s*[:=]/i.test(input) &&
          <p role="alert" className="recovery">Possible private information detected. Remove contact details or credentials before saving or analysing.</p>}

        {name && !demo && <div className="saveRow">
          <span>Live requests, reviews and drafts save to {name}. Delete saved projects in My Projects.</span>
          <button type="button" className="link" disabled={busy || offline || expired || !input.trim() || saved===input} onClick={async()=>{
            if(submitting.current) return;
            submitting.current=true;
            setSaving(true);
            try { await saveRequest(); notify("Request saved."); }
            catch { notify("Could not save. Check your account and try again."); }
            finally { submitting.current=false; setSaving(false); }
          }}>{saved===input && saved ? "Saved" : "Save request"}</button>
        </div>}
        {analysis && <div className="analysisClock" aria-hidden="true"><b>Live analysis</b><span>{elapsed}s elapsed · {Math.max(0,35-elapsed)}s until timeout</span></div>}
        {busy && <progress className="fullwidth analysisProgress" aria-label={saving ? "Saving request" : "Analysing request"}/>}
        <p className={!busy && !notice && !failed ? "reviewAnnouncement" : failed && !demo && !busy ? "feedback recovery" : "feedback"} data-positive={busy || notice === "Request saved."}>
          <span role="status">
          {saving ? "Saving your request…" : analysis ? elapsed>=25 ? "Still waiting. If analysis times out, you can retry or create a manual draft." : elapsed>=10 ? "Waiting for Groq. Stopping keeps your request here." : "Checking the request for evidence and open questions…" : notice}
          </span>
          {failed && !demo && !busy && <> Your request is still here. {!/retry|draft|stopped/i.test(notice) && recovery}</>}
        </p>
        <button className="primary fullwidth submit" disabled={busy || (!demo && (offline || expired || retryIn > 0))}>
          {analysis ? "Analysing request…" : !demo && retryIn ? `Retry in ${retryIn}s` : failed && !demo ? "Retry analysis" : <><ActionMark kind="puzzle"/>Find the missing pieces</>}
        </button>
        {analysis && <button type="button" className="outline" onClick={() => analysis.abort()}>Stop analysis</button>}
        {(failed || offline) && !expired && !demo && !busy && input.trim() && input.length<=10000 && partialProject(input) &&
          <button type="button" className="outline" onClick={async()=>{
            const partial=partialProject(input);
            if(!partial || !await ask({title:"Review a partial draft?",message:"This uses up to 30 local excerpts. Some details may be missing. Nothing is confirmed. "+(project?"It replaces the current workspace, including unsaved edits.":""),action:"Review excerpts",destructive:!!project && unsaved})) return;
            setProjectId(crypto.randomUUID());
            setProject(partial);
            setSelected(partial.pieces[0].key);
            setManual(null);
            setStale(false);
            setUndo(null);
            setFailed(false);
            navigate("Review");
          }}>Start local review</button>}
        {(failed || offline || expired) && !demo && <button type="button" className="outline" disabled={busy || !input.trim()} onClick={async () => {
          if (project && !await ask({title:"Start a manual draft?", message:"This replaces the current project in this tab. Unsaved answers and edits will be lost.", action:"Start manual draft", destructive:unsaved})) return;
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
    {screen === "Review" && project && hasReview && <Assembly project={project} answers={answers} selected={selected}
      hideTip={reviewTipDismissed} dismissTip={()=>setReviewTipDismissed(true)} changeFindings={(next,dismissed)=>{
      setUndo(project);
      setProject({...project,pieces:next,dismissed});
      if(manual!==null) setStale(true);
      setCopied("");
      setFallback("");
      notify("");
    }} select={key => {setSelected(key); notify("");}} update={update} copy={() => copy("questions")} brief={() => navigate("Brief")} notice={notice}/>}
    {screen === "Brief" && project && <>
      {stale && <section className="draftWarning" role="alert">
        <b>Outdated brief · Review changed since you edited this brief</b>
        <p>Your edits are safe here. Preview and export use the latest review without your edits.</p>
        <button className="outline" onClick={()=>setPreview(!preview)}>{preview ? "See manual edits" : "Check updated draft"}</button>
      </section>}
      {backup?.id===projectId && <button className="outline restoreEdits" onClick={async ()=>{
        if(manual!==null && !await ask({title:"Restore previous edits?", message:"Your current edits will be replaced by the draft from before the rebuild.", action:"Restore edits", destructive:true})) return;
        setManual(backup.text);
        setStale(true);
        setPreview(false);
        setBackup(null);
        notify("Previous edits restored.");
      }}>Restore previous edits</button>}
      <dialog className="accountPanel exportWarning" ref={exportDialog} aria-labelledby="exportTitle">
        <h2 id="exportTitle">Review changed before export</h2>
        <p>The latest review excludes your manual edits. Your edited draft will stay in the editor.</p>
        <button className="outline" onClick={()=>exportDialog.current?.close()}>Cancel</button>
        <button className="outline" onClick={()=>{exportDialog.current?.close();setPreview(true)}}>Check updated draft</button>
        <button className="primary" onClick={()=>{exportDialog.current?.close();pendingExport.current?.();pendingExport.current=null}}>Use latest review</button>
      </dialog>
      <div className="briefheading">
        <DeskArt brief/>
        <h1>Project brief</h1>
        {pieces.length ? <div className="briefProgress">
          <progress aria-label="Decisions covered" value={pieces.length-open.length} max={pieces.length}/>
          <span>{pieces.length-open.length} of {pieces.length} decisions covered</span>
          <b>{pieces.length ? readiness(open) : "No active decisions"}</b>
          <strong>{blockerProgress(open)}</strong>
        </div> : hasReview ? <p>All decisions dismissed. Restore or add work in Review.</p> : <p>Manual draft · Check the original request, add confirmed scope and list your open questions.</p>}
      </div>
      <div className="briefDesk" data-review={!!pieces.length}>
      <div className="briefEditor">
      <div className="paper document"><div className="flex">
        <label className="mono" htmlFor={preview ? undefined : "brief"}><ActionMark kind="brief"/>{project.title.toUpperCase()}</label>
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
        if (briefHeadings.includes(line) || line==="Estimation readiness" || line==="Outside the current estimate") return <h2 key={i}>{line}</h2>;
        return <div key={i}>{line.split(/(To be confirmed)/g).map((part,j) => part === "To be confirmed" ? <mark key={j} className="active">{part}</mark> : part)}</div>;
      })}</article>
      {!preview && <textarea id="brief" ref={editor} value={manual ?? draft} onChange={e => {setManual(e.target.value); setCopied(""); setFallback(""); notify("");}}/>}
      <div className="actions flex briefactions"><span role="status">{notice}</span>
      {!notice && <small>{(preview ? draft : manual ?? draft).match(/\S+/g)?.length ?? 0} words</small>}
      <div>{hasReview && <button className="outline" onClick={regenerate}>Rebuild from review</button>}<button className="primary" onClick={() => requestExport(()=>copy("brief"))}>{copied === "brief" ? "Brief copied" : <><ActionMark kind="copy"/>Copy brief</>}</button></div></div>
      </div></div>
      {!!pieces.length && <div className="briefRail">
        <section className="paper briefChecks">
          <h2>Before sharing</h2>
          {open.length > 0 && <details className="openDecisions">
            <summary>Review {open.length} open decision{open.length === 1 ? "" : "s"}</summary>
            {open.map(item=><button className="outline" key={item.key} onClick={()=>navigate("Review",item.key)}>
              <b>{item.name}</b><span>{item.question}</span>
            </button>)}
          </details>}
      {pieces.some(p=>p.versions?.length) || !!project.dismissed?.length ? <details className="clientEmail">
        <summary>Scope changes · internal review</summary>
        {[...pieces,...(project.dismissed ?? [])].map(p=>{
          const last=p.versions?.at(-1);
          if(!last) return null;
          const before=p.versions?.findLast(v=>v.previous && v.previous!==v.wording)?.previous;
          return <div key={p.key}><b>{p.name} · {last.change}</b>
            {before && <p>Before · <del>{before}</del></p>}
            <p>Now · {last.change==="Removed" ? "Removed from scope" : p.conflict ? "Awaiting clarification" : last.wording}</p>
          </div>;
        })}
      </details> : null}
      {!!open.length && <details className="clientEmail">
        <summary>Preview clarification email</summary>
        <pre>{email}</pre>
        <button className="outline" onClick={()=>copy("email")}>{copied==="email" ? "Email copied" : "Copy email"}</button>
        <button className="outline" disabled={exporting} onClick={async()=>{
          setExporting(true);
          try { await downloadDocx(clarificationDocument(project.title,open),"Client-questions.docx"); }
          catch { notify("Could not create the document. Copy the email instead."); }
          finally { setExporting(false); }
        }}>Download client questions (.docx)</button>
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
        </section>
      <section className="paper reviewtools checklist">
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
          <button className="primary" onClick={() => requestExport(()=>copy("all"))}>{copied === "all" ? "All sections copied" : "Copy everything"}</button>
        </div>
      </section>
      </div>}
      </div>
    </>}
    {fallback && <textarea className="answer" aria-label="Copy manually" readOnly value={fallback} onFocus={e => e.target.select()}/>}
    {(screen==="Brief" || (screen==="Review" && undo)) && <div className="projectTools" role="group" aria-label="Document actions">
      {undo && <button className="outline" onClick={()=>{
        setProject(undo);
        setEdits(stack=>stack.slice(0,-1));
        setSelected(undo.pieces.some(p=>p.key===selected) ? selected : undo.pieces[0]?.key ?? "");
        setStale(manual!==null);
        setFallback("");
        setCopied("");
        notify("Last review edit undone.");
      }}>Undo review edit</button>}
      {screen === "Brief" && <>
        <button className="outline" onClick={() => requestExport(()=>window.print())}>Print / Save PDF</button>
        <button className="outline" disabled={exporting} onClick={()=>requestExport(async()=>{
          setExporting(true);
          try { await downloadDocx(draft); }
          catch { notify("Word export failed. Try again or copy the brief."); }
          finally { setExporting(false); }
        })}>{exporting ? "Preparing document…" : "Download for Word (.docx)"}</button>
      </>}
    </div>}
    </>}
    {name && library && <section className="accountPanel library" aria-label="My projects">
      <div className="libraryHeading"><LibraryTitle/>{newProject}</div>
      <div className="libraryBar">
        <span>Active projects save automatically. Save examples manually.</span>
        {project && <button className="outline" disabled={!edited || syncing || offline || expired || !!failedVersion} onClick={checkpoint}>Save current version</button>}
      </div>
      <div className="libraryTabs" role="group" aria-label="Project views">
        {["Active","Archived","History"].map(view=><button key={view} aria-pressed={filter===view}
          onClick={()=>{setFilter(view);setHistoryId("");setSort("Last updated");}}>
          {view}<span aria-hidden="true">{view==="History"?history.length:latest.filter(v=>v.archived===(view==="Archived")).length}</span>
        </button>)}
      </div>
      <LibraryFilters label={inHistory?"Search history":"Search projects"} value={search} onSearch={setSearch}>
        {inHistory && <label>Project<select value={historyId} onChange={e=>setHistoryId(e.target.value)}>
          <option value="">All projects</option>
          {latest.map(v=><option key={v.id} value={v.id}>{v.project.title}{v.archived?" (archived)":""}</option>)}
        </select></label>}
        <label>Sort by<select value={sort} onChange={event=>setSort(event.target.value)}>
          <option>Last updated</option><option>Name</option><option>Readiness</option>
        </select></label>
      </LibraryFilters>
      <p aria-live="polite">{saveNotice}</p>
      {!visible.length && <div className="paper libraryEmpty">
        <b>{search ? "No matching projects" : filter==="Archived" ? "No archived projects" : "No saved projects yet"}</b>
        {search ? <button className="link" onClick={()=>setSearch("")}>Clear search</button> :
          filter==="Archived" ? <p>Projects you archive appear here. Restore them whenever you need them.</p> :
          <><p>Analyse a request or save an example to see it here.</p>
            <button className="outline" onClick={() => navigate("Request")}><ActionMark kind="brief"/>Go to request</button></>}
      </div>}
      <div className={inHistory?"historyStream":"projectGrid"}>
      {visible.map(version => {
        const revisions=revisionsByProject.get(version.id)!;
        const index=revisions.indexOf(version);
        const previous=revisions[index+1];
        return <article className="paper projectSheet" key={version.revision}>
        <div className="libraryRow">
          {inHistory ? <span className="versionNumber">V{revisions.length-index}</span> :
            <FolderArt id={version.id}/>}
          <div className="projectName">
            <h3>{version.project.title}</h3>
            <small>{inHistory ? revisionChange(version,previous) : version.project.demo ? "Example" : "Client request"} · <SavedTime created={version.created}/></small>
          </div>
          <span className="projectStatus" data-ready={version.status==="Ready for review"}>{version.status==="1 open decisions" ? "1 open decision" : version.status}</span>
        </div>
        {inHistory ? <details className="savedPreview"><summary>Preview saved brief</summary><p>{version.draft}</p></details> :
          <><p className="projectExcerpt">{version.project.source}</p><VersionProgress version={version}/></>}
        <div className="libraryActions">
        <button className="primary" onClick={async () => {
          if ((project || input.trim()) && !await ask({title:"Open saved version?", message:unsaved ? "Opening this version will discard unsaved changes in your workspace." : "This version will replace the current project in your workspace.", action:"Open version", destructive:unsaved})) return;
          setDismissedSave(savedRevision);
          setOpened(version);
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
        {inHistory && <button className="outline" disabled={syncing || offline || expired || !!failedVersion}
          onClick={async()=>{
            const base=version.project.title.slice(0,48);
            let title=base+" (copy)";
            for(let i=2;latest.some(v=>v.project.title===title);i++) title=base+" (copy "+i+")";
            const duplicate=titledVersion({...version,id:crypto.randomUUID(),archived:false},title);
            if(await save(duplicate)) { setSearch(""); setHistoryId(""); setFilter("Active"); setSort("Last updated"); }
          }}><ActionIcon action="duplicate"/>Duplicate this version</button>}
        {project && <button className="outline compareAction" onClick={() => {
          navigate("Brief");
          setComparison(version);
          requestAnimationFrame(()=>document.querySelector(".comparison")?.scrollIntoView({block:"start"}));
        }}><ActionIcon action="compare"/>Compare with current</button>}
        {!inHistory && <button className="link versionsLink" onClick={()=>{
          setHistoryId(version.id);
          setSearch("");
          setFilter("History");
          setSort("Last updated");
          document.querySelector(".libraryHeading")?.scrollIntoView();
        }}><ActionIcon action="history"/>{revisions.length} {revisions.length===1?"version":"versions"}</button>}
        </div>
        {!inHistory && <details className="manageProject">
          <summary>Manage project</summary>
          <div className="libraryActions">
          <button className="outline" onClick={()=>{
            setRenameId(version.id);
            setTitleInput(version.project.title);
            setRenameError("");
            renameDialog.current?.showModal();
            requestAnimationFrame(()=>renameDialog.current?.querySelector("input")?.select());
          }}><ActionIcon action="rename"/>Rename</button>
          <button className="outline" disabled={syncing || offline || expired || !!failedVersion} onClick={()=>save({...titledVersion(version,version.project.title+" copy"),id:crypto.randomUUID(),archived:false})}><ActionIcon action="duplicate"/>Duplicate</button>
          <button className="outline" disabled={syncing || offline || expired || !!failedVersion} onClick={()=>save({...version,revision:crypto.randomUUID(),created:Date.now(),archived:!version.archived})}><ActionIcon action="archive"/>{version.archived ? "Unarchive" : "Archive"}</button>
        <button className="outline deleteProject" onClick={()=>{
          setTarget(latest.find(item=>item.id===version.id) ?? version);
          setDeleteError("");
          deleteDialog.current?.showModal();
        }}><ActionIcon action="delete"/>Delete</button>
          </div>
        </details>}
      </article>})}
      </div>
      <dialog ref={deleteDialog} className="accountPanel renameDialog" aria-labelledby="deleteTitle"
        onCancel={event=>{if (deleting) event.preventDefault();}} onClose={()=>setTarget(null)}>
        <h2 id="deleteTitle">Delete project?</h2>
        <p>This permanently deletes <strong>{target?.project.title}</strong> and all its saved versions.
          {target?.id===projectId && " This also closes the current draft and discards unsaved edits."}</p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="renameActions">
          <button className="outline" disabled={deleting} onClick={()=>deleteDialog.current?.close()}>Cancel</button>
          <button className="primary destructive" disabled={deleting || offline || expired || syncing || !!failedVersion} onClick={async()=>{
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
            } catch(error) {
              if(error instanceof AccountError && error.status===401) { expire(); deleteDialog.current?.close(); }
              else setDeleteError("Could not delete the project. Check your connection and retry.");
            }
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
          if (syncing || expired || offline || failedVersion) return setRenameError("Finish saving or reconnect before renaming.");
          if (!title) return setRenameError("Enter a project name.");
          if (title===savedVersion.project.title) return renameDialog.current?.close();
          const current = snapshot?.id===renameId ? snapshot : null;
          const renamed = titledVersion({...savedVersion,...current,archived:savedVersion.archived},title);
          setRenaming(true);
          const success = await save(renamed,true);
          setRenaming(false);
          if (!success) return setRenameError("Could not save this name. Check your connection and try again.");
          if (current) {
            setOpened(null);
            setProject(renamed.project);
            setEdits(stack=>stack.map(previous=>({...previous,title})));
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
      {[comparison.draft, draft].map((value, side) => <article className="paper" key={side}>
        <h2>{side ? "Current brief" : "Saved brief"}</h2>
        {value.split("\n").map((line, i) => <div key={i}>
          {(side ? comparison.draft : draft).split("\n").includes(line) ? line : <mark>{side ? "+ " : "− "}{line}</mark>}
        </div>)}
      </article>)}
    </section>}
    {!library && project && newProject}
    </main><footer className="footer">{dashboard}<span>{name ? saveNotice || "Live projects autosave to your account." : storageError ? "Guest mode · Copy your draft before leaving." : remember && !demo ? "Guest mode · Saved in this tab." : "Guest mode · No sign-in needed. Refreshing clears this session."}</span><div className="dots" aria-hidden="true">{pieces.map(p => <span key={p.key} className={answers[p.key] ? "answered" : p.type === "confirmed" ? "full" : ""}/>)}</div>
      <span className="mono" aria-live="polite">{project ? "DRAFT · " + open.length + " OPEN DECISION" + (open.length === 1 ? "" : "S") : "DRAFT"}</span>
    </footer>
  </div>;
}

function revisionChange(item:Snapshot,previous?:Snapshot) {
  if(!previous) return "First save";
  if(previous.archived!==item.archived) return item.archived ? "Archived" : "Restored";
  if(previous.project.title!==item.project.title) return "Renamed from "+previous.project.title;
  if(previous.manual!==item.manual) return item.manual===null ? "Brief rebuilt" : "Brief edited";
  if(previous.project.pieces.length!==item.project.pieces.length) return item.project.pieces.length>previous.project.pieces.length ? "Scope added" : "Scope removed";
  return previous.draft!==item.draft ? "Brief updated" : "Review updated";
}

function VersionProgress({version}:{version:Snapshot}) {
  const {total,covered,blockers}=projectProgress(version.project);
  return total ? <div className="versionProgress">
    <progress value={covered} max={total} aria-label="Decisions covered"/>
    {covered}/{total} covered · {blockers} estimation blocker{blockers===1 ? "" : "s"}
  </div> : null;
}

function ScopeChanges({before,after,draft}:{before:Snapshot;after:Project;draft:string}) {
  const previous=new Map(before.project.pieces.map(p=>[p.key,p]));
  const currentIds=new Set(after.pieces.map(p=>p.key));
  const wording=(p:Piece)=>p.reply?.text || p.edit || p.statement || p.question || p.name;
  const from=projectProgress(before.project);
  const to=projectProgress(after);
  type Change = {kind:"Added"|"Modified"|"Removed";name:string;prior:string;current:string;detail?:string};
  const changes=after.pieces.flatMap<Change>(p=>{
    const prior=previous.get(p.key);
    if(!prior) return [{kind:"Added",name:p.name,prior:"",current:wording(p)}];
    if(wording(prior)!==wording(p) || prior.name!==p.name || prior.type!==p.type || prior.reply?.reviewed!==p.reply?.reviewed ||
      prior.question!==p.question || prior.conflict!==p.conflict)
      return [{kind:"Modified",name:p.name,prior:wording(prior),current:wording(p),
        detail:prior.reply?.reviewed && !p.reply?.reviewed ? "Approval withdrawn" :
          p.conflict ? "Reopened for review" : p.reply?.reviewed ? "Reply accepted" : p.type}];
    return [];
  });
  for(const p of before.project.pieces) if(!currentIds.has(p.key)) changes.push({kind:"Removed",name:p.name,prior:wording(p),current:""});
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
    <p>Estimation blockers · {from.blockers} before, {to.blockers} now · {to.total ? to.blockers ? "Resolve before estimating" : "Ready to estimate" : "No active decisions"}</p>
    {changes.map((change,i)=><div className="scopeDelta" key={i}>
      <span className="changeFlag" data-change={change.kind}>{change.kind}</span>
      <b>{change.name}</b> {change.detail}
      {change.prior && <p>Previous · {change.prior}</p>}
      {change.current && <p>Updated · {change.current}</p>}
    </div>)}
    {added.map(item=><p key={item}>New deliverable to estimate · {item}</p>)}
    {removed.map(item=><p key={item}>No longer eligible · {item}</p>)}
    {proposals.map((line,index)=><p key={index}>Possible extra work · {line}</p>)}
    {!changes.length && !added.length && !removed.length && !proposals.length && <p>No additional work detected. Check the wording below.</p>}
  </div>;
}
