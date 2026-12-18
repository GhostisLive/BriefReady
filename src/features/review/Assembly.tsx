"use client";

import { diffWordsWithSpace } from "diff";
import { Fragment, useState } from "react";
import { recordChange, automaticLinks, revisionWarnings, suggestAffected, readiness, affectedKeys, blockerReason, Answers, Piece, Project, blockerProgress, openQuestions, priorities, priority, unanswered } from "./project";

function SourceQuote({ project, piece }: { project: Project; piece: Piece }) {
  const spans = [...piece.evidence].sort((a,b) => a.start-b.start);
  const fragments = spans.map((span,index) => {
    const before = project.source.slice(index ? spans[index-1].end : 0, span.start);

    return <Fragment key={span.start}>{before}<mark className="active">{span.quote}</mark></Fragment>;
  });
  const full = <p className="quote">“{fragments}{project.source.slice(spans.at(-1)?.end ?? 0)}”</p>;
  if (project.source.length <= 360) return full;
  return <>
    {spans.length ? <p className="quote excerpt">{spans.map(span =>
      <mark className="active" key={span.start}>{span.quote}</mark>)}</p> : <p className="hint">No matching quote in the request.</p>}
    <details className="fullRequest" key={piece.key}><summary>Read full request</summary>{full}</details>
  </>;
}

type Update = (key: string, patch: Partial<Piece>) => void;

function impactChecks(wording: string) {
  if (/stock|inventory/i.test(wording)) {
    return ["Check how available stock is tracked.", "Test two requests for the last item."];
  }
  if (/appointment|booking|slot|preferred time|request a time/i.test(wording)) {
    return /instant|immediate|live availability|reserve a slot/i.test(wording)
      ? ["Identify the calendar that supplies live availability.", "Test overlapping bookings and cancelled slots."]
      : ["Identify who reviews requests and contacts patients or customers.", "Test unavailable times and delayed confirmations."];
  }
  return ["Identify who or what this workflow depends on.", "Agree on a success case and a failure case to test."];
}

function ForkQuestion({text}: {text: string}) {
  const [result, setResult] = useState<"ready" | "copied" | "manual">("ready");
  async function copyQuestion() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }
  return <div className="questionTitle">
    <h2>{text}</h2>
    <button type="button" className="link" onClick={copyQuestion}>Copy question</button>
    <span role="status">{result === "copied" ? "Question copied." : result === "manual" ? "Select the question above to copy manually." : ""}</span>
  </div>;
}

function ReplyChanges({before,after}:{before:string;after:string}) {
  const changes = after.trim() ? diffWordsWithSpace(before,after,{maxEditLength:400}) : [];
  return <>
    <div><b>Current reply</b><p>{changes?.length ? changes.map((part,i) =>
      part.removed ? <del key={i}>{part.value}</del> : part.added ? null : part.value
    ) : before}</p></div>
    <div><b>Proposed reply</b><p>{changes?.length ? changes.map((part,i) =>
      part.added ? <ins key={i}>{part.value}</ins> : part.removed ? null : part.value
    ) : after.trim() || "Enter the revised wording below."}</p></div>
  </>;
}

function Inspector({ piece, pieces, update }: { piece: Piece; pieces: Piece[]; update: Update }) {
  const {key, fork, reply} = piece;
  const links = affectedKeys(piece,pieces);
  const value = piece.answerDraft ?? "";
  const suggestions=suggestAffected(value,pieces,links);
  const automatic=automaticLinks(piece,pieces);
  const warnings=revisionWarnings(piece,value);
  const [ack, setAck] = useState(false);
  const pending = reply && /\b(?:undecided|pending approval|awaiting access|waiting for approval|not yet available|not sure|not decided|haven[’']t decided|tbd|to be confirmed|don[’']t know)\b/i.test(reply.text);
  const conflict = piece.conflict || (reply && (piece.evidence.some(e => /\b(no|not|only|must|never|without|exclude|omit|disable|add|include|enable)\b|\d/i.test(e.quote)) || !!piece.deliverable || !!fork ||
    /\b(no|never|instead|exclude|omit|without|cancel|remove|not)\b/i.test(reply.text)));
  const question = piece.question || "What should change about " + piece.name + "?";
  const choice = piece.selection;
  const alternative = choice === "A" || choice === "B";
  const meaning = choice === "A" ? fork?.first : choice === "B" ? fork?.second : undefined;
  const implication = choice === "A" ? fork?.firstImplication : choice === "B" ? fork?.secondImplication : undefined;
  const other = choice === "A" ? fork?.second : fork?.first;
  return <div className="reviewtools">
    <details><summary>Edit explanation</summary>
      <p className="hint">Saving keeps the original quote and reopens this decision for review.</p>
      <form onSubmit={e => {
        e.preventDefault();
        const edit = String(new FormData(e.currentTarget).get("finding")).trim();
        setAck(false);
        if (edit && edit !== (piece.edit ?? piece.why)) update(key, {
          edit, findingDraft:undefined, type:"unclear", question, reviewed:false,
          reply:reply && {...reply, reviewed:false},
        });
        if (edit) e.currentTarget.closest("details")?.removeAttribute("open");
      }}>
        <textarea className="answer" aria-label="Finding wording" name="finding" value={piece.findingDraft ?? piece.edit ?? piece.why} onChange={e => update(key,{findingDraft:e.target.value})} required/>
        <button className="outline">Save as unresolved</button>
      </form>
    </details>
    {fork && !reply && <fieldset className="fork">
      <legend>Scope Fork · Compare possible meanings</legend>
      <p className="hint">Your choice is private. Only a reviewed client reply enters the brief.</p>
      <details>
        <summary>Compare dependencies before choosing</summary>
        {[fork.first,fork.second].map((title,index)=><div key={index}>
          <strong>{title}</strong>
          <ul>{impactChecks(title+" "+(index ? fork.secondImplication : fork.firstImplication)).map(item=><li key={item}>{item}</li>)}</ul>
        </div>)}
      </details>
      <div className="options">{[
        {option:"A", title:fork.first, detail:fork.firstImplication},
        {option:"B", title:fork.second, detail:fork.secondImplication},
        {option:"Something else"}, {option:"Not decided"}
      ].map(({option,title,detail}) =>
        <div key={option} className="forkOption">
          <label>
            <input type="radio" name="fork" checked={choice === option} onChange={() => update(key,{selection:option})}/>
            <span><b>{option}{title && " · " + title}</b>{detail && <span>{detail}</span>}</span>
          </label>
          {choice === option && option !== "Not decided" && <>
            <small>Tentative</small>
            {meaning && <details>
              <summary>Scope impact</summary>
              <ul>{impactChecks(meaning + " " + (implication ?? "")).map(check => <li key={check}>{check}</li>)}</ul>
            </details>}
          </>}
        </div>)}</div>
    </fieldset>}
    {!!piece.versions?.length && <details>
      <summary>Requirement history ({piece.versions.length})</summary>
      {piece.versions.map((v,i)=><p key={i}><b>{i+1} · {v.change}</b>
        {v.previous && v.previous!==v.wording && <><br/>Previous · {v.previous}</>}
        <br/>{v.wording}</p>)}
    </details>}
    {!!piece.history?.length && <section aria-label="Reply history">
      <h3>Earlier replies</h3>
      {piece.history.map((old,i) => <p key={i}><b>Version {i+1} · {old.reviewed ? "Accepted" : "Unresolved"}</b><br/>{old.question}<br/>{old.text}
        {old.affectedFindingIds && old.affectedFindingIds.length>1 && <><br/>Affected decisions · {pieces.filter(p=>old.affectedFindingIds?.includes(p.key)).map(p=>p.name).join(", ")}</>}
      </p>)}
    </section>}
    {piece.relatedHistory?.map((old,i) => <p key={i}>Earlier linked reply · {old.question}<br/>{old.text}</p>)}
    {piece.revision && <p className="evidence"><b>Related client reply</b><br/>{piece.revision.question}<br/>{piece.revision.text}</p>}
    {piece.conflict && !reply && <strong role="alert">Conflicting request evidence. Check the highlighted wording before recording a reply.</strong>}
    {reply && piece.answerDraft === undefined ? <div className={reply.reviewed ? "evidence accepted" : "evidence"}>
      <h3 role="status">{reply.reviewed ? "Reviewed client reply" : "Review evidence"}</h3>
      <p className="replyGuide">{reply.reviewed
        ? "Accepted for the brief. Reopen it if the client changes their answer."
        : "Step 2 of 2 · Check the reply against the request. Accept it only if it resolves this decision."}</p>
      {reply.question !== piece.question && <p>{reply.question}</p>}
      {!reply.reviewed && <p><b>Original request</b><br/>{piece.evidence.map(e => e.quote).join(" / ") || "No quoted requirement"}</p>}
      {!reply.reviewed && meaning && <p><b>Tentative selection</b><br/>{meaning}</p>}
      {!reply.reviewed && piece.history?.at(-1)?.reviewed ?
        <div className="revisionPair"><ReplyChanges before={piece.history.at(-1)!.text} after={reply.text}/></div> :
        <p><b>Client reply</b><br/>{reply.text}</p>}
      {!reply.reviewed && meaning && <p className="compareReply">
        {alternative && other && reply.text.toLowerCase().includes(other.toLowerCase())
          ? "The reply mentions the other option. Check which meaning the client intended."
          : "Compare the reply with your tentative selection. Only the reviewed client wording will enter the brief."}
      </p>}
      {conflict && !reply.reviewed && <strong className="conflictNotice" role="alert">Possible conflict · {piece.history?.length
        ? "The reply has changed. Check the revised scope before accepting."
        : fork ? "Check how the client wants this workflow to work before accepting." : "Check the reply against the original wording before accepting."}</strong>}
      {conflict && reply.reviewed && <p>Conflict check completed.</p>}
      {!reply.reviewed && <>
        {conflict && <label><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)}/> I checked the original and resolved any conflict.</label>}
        {pending && <p role="status">This answer leaves a decision open. Reopen it when the client clarifies.</p>}
        <button disabled={!!pending || (!!conflict && !ack)} className="primary fullwidth" onClick={() => update(key,{reply:{...reply, reviewed:true}})}>Accept reviewed reply</button>
      </>}
      {reply.reviewed && <button className="outline" onClick={()=>{setAck(false); update(key,{answerDraft:""});}}>Add revised reply</button>}
      <button className="link" onClick={() => {setAck(false); update(key,{answerDraft:reply.text, reply:undefined, reviewed:false});}}>Reopen this decision</button>
    </div> : <form onSubmit={e => {
      e.preventDefault();
      if (value.trim()) update(key,{answerDraft:undefined, type:piece.type === "confirmed" ? "unclear" : piece.type, reviewed:false, question, reply:{question,questionId:piece.questionId ?? key,affectedFindingIds:links,text:value,reviewed:false}});
    }}>
      {reply && <div className="revisionPair" aria-label="Compare replies" role="group">
        <ReplyChanges before={reply.text} after={value}/>
        <button type="button" className="link" onClick={()=>update(key,{answerDraft:undefined,skippedLinks:undefined,affected:reply.affectedFindingIds?.filter(id=>id!==key)})}>Cancel revision</button></div>}
      <label className="replyLabel" htmlFor="client-answer">Client answer</label>
      <p id="reply-guide" className="replyGuide">Step 1 of 2 · Paste the client’s exact words. You’ll review them before adding them to the brief.</p>
      <textarea id="client-answer" className="answer" aria-label="Client answer" aria-describedby="reply-guide" placeholder="Enter the client's actual answer…" value={value} onChange={e => update(key,{answerDraft:e.target.value})} required/>
      {warnings.map(warning=><p role="status" className="evidence" key={warning}>{warning}</p>)}
      {suggestions.length>0 && <section className="evidence" aria-label="Suggested decisions">
        <h3>May also be affected</h3>
        <p>Link a decision to reopen it for review when you apply this reply.</p>
        {suggestions.map(({piece:p,matches})=><p key={p.key}>
          <button className="link" type="button" onClick={()=>update(key,{affected:[...(piece.affected ?? []),p.key]})}>Link {p.name}</button>
          <br/><small>Related terms · {matches.slice(0,4).join(", ")}</small>
        </p>)}
      </section>}
      {pieces.length > 1 && <details>
        <summary>Does this reply affect other decisions?</summary>
        <p>Checked decisions reopen for separate review and leave the checklist.</p>
        {pieces.filter(p=>p.key !== key).map(p=><label key={p.key} style={{display:"block"}}>
          <input type="checkbox" disabled={!!piece.questionId && piece.questionId===p.questionId} checked={links.includes(p.key)} onChange={e=>{
            const ids=piece.affected ?? [];
            const skipped=piece.skippedLinks ?? [];
            update(key,{affected:e.target.checked ? [...ids,p.key] : ids.filter(id=>id!==p.key),
              skippedLinks:e.target.checked ? skipped.filter(id=>id!==p.key) : [...skipped,p.key]});
          }}/> {p.name}
        </label>)}
      </details>}
      {!!value.trim() && <section className="evidence" aria-label="Impact preview">
        <h3>Decisions to review ({links.length})</h3>
        {links.length>1 && <strong className="scopeNotice">Submitting reopens {links.length-1} linked {links.length===2 ? "decision" : "decisions"}. Check the list before continuing.</strong>}
        {pieces.filter(p=>links.includes(p.key)).map(p=><p key={p.key}>
          <b>{p.name}</b> · {p.key===key ? "Awaiting approval" : "Reopens for separate review"}
          {automatic.includes(p.key) && " · Automatically linked. Uncheck above to exclude."}
          {p.key!==key && p.reply?.reviewed && revisionWarnings(p,value).map(w=><span key={w}> · {w}</span>)}
          {p.reviewed && " · Removed from checklist"}
          {p.key !== key && <><br/>{p.reply?.text || p.statement || p.why}</>}
        </p>)}
      </section>}
      <button className="primary fullwidth" disabled={!value.trim()}>Review client answer</button>
    </form>}
  </div>;
}

export default function Assembly({ project, answers, selected: active, select, changeFindings, update, copy, brief, notice }: {
  project: Project; answers: Answers; selected: string; select: (key: string) => void;
  changeFindings: (pieces: Piece[], dismissed: Piece[]) => void; update: Update; copy: () => void; brief: () => void; notice: string;
}) {
  const { pieces, dismissed = [] } = project;
  const [expanded,setExpanded] = useState(false);

  const [filter, setFilter] = useState("All");
  const filters = ["All", "Confirmed", "Unclear", "Missing", "Reviewed replies", "Compare meanings", ...priorities];
  const pending = openQuestions(pieces, answers);
  const blockers = pending.filter(p=>priority(p)===priorities[0]);
  function matches(p: Piece, label: string) {
    if (label === "All") return true;
    if (label === priority(p)) return unanswered(p,answers);
    if (label === "Compare meanings") return !!p.fork && !p.reply?.reviewed;
    return p.reply?.reviewed ? label === "Reviewed replies" : p.type === label.toLowerCase();
  }
  const grouped = pieces.length >= 12 && filter === "All";
  const visible = grouped ? [...pending,...pieces.filter(p=>!unanswered(p,answers))] : pieces.filter(p => matches(p,filter));
  const group = (p: Piece) => unanswered(p,answers) ? priority(p) : "Covered decisions";
  const selected = visible.find(p => p.key === active)?.key ?? visible[0]?.key;
  const index = pieces.findIndex(p => p.key === selected);
  const piece = pieces[index];
  const queue = pending.filter(p => visible.includes(p));
  const position = queue.findIndex(p => p.key === selected);
  function moveTo(target: Piece) {
    select(target.key);
    const inspector = document.getElementById("inspector");
    const mobile = window.matchMedia("(max-width: 760px)").matches;
    inspector?.focus({preventScroll:true});
    inspector?.scrollIntoView({block:mobile ? "start" : "nearest"});
  }
  function reveal(target: Piece) {
    setFilter("All");
    setExpanded(true);
    requestAnimationFrame(() => moveTo(target));
  }
  const open = pending.length;
  const next = pending.find(item=>item.reply && !item.reply.reviewed) ?? pending[0];
  const number = (i: number) => String(i+1).padStart(2,"0");
  return <>
    <div className="reviewheading">
      <div>
        <h1>{project.title}</h1>
        <div className="estimate" aria-live="polite">
          <b>{pieces.length ? readiness(pending) : "No active decisions"}</b>
          <strong>{blockerProgress(pending)}</strong>
        </div>
        <p>{!pieces.length ? "Restore a dismissed decision or add a requirement." : open ? `${open} of ${pieces.length} decisions still need clarification.` : "All tracked decisions are covered."}</p>
      </div>
      <div className="reviewNext" role="group" aria-label="Recommended next step">
        {next && <button className="primary" onClick={() => reveal(next)}>{next.reply ? "Check reply" : "Review next"} · {next.name} →</button>}
        <button className={next ? "outline" : "primary"} onClick={brief}>Open project brief →</button>
      </div>
    </div>
    <div className="reviewControls">
      {blockers.length > 0 && <details className="blockerPanel">
        <summary>What blocks the estimate? ({blockers.length})</summary>
        {blockers.map(item=><button className="outline" key={item.key} onClick={()=>reveal(item)}>
          <b>{item.name} →</b><span>{blockerReason(item)}</span>
        </button>)}
      </details>}
      <details>
        <summary>Add requirement</summary>
        <form onSubmit={event=>{
          event.preventDefault();
          const form = event.currentTarget;
          const name = String(new FormData(form).get("requirement")).trim();
          if (!name) return;
          const item: Piece = {key:crypto.randomUUID(), name, type:"missing", deliverable:true,
            question:"Should the scope include “"+name+"”? Please confirm the work required.",
            why:"Added during review. Confirm the scope with the client.", evidence:[]};
          changeFindings([...pieces,recordChange(item,"Added")],dismissed);
          form.reset();
          form.closest("details")?.removeAttribute("open");
          reveal(item);
        }}>
          <label>Work to confirm<input name="requirement" required maxLength={200} pattern=".*\S.*" placeholder="For example, a returns portal"/></label>
          <button className="primary">Add for client review</button>
        </form>
      </details>
      {!!dismissed.length && <details><summary>Dismissed ({dismissed.length})</summary>
        {dismissed.map(item=><button className="outline" key={item.key} onClick={()=>{
          changeFindings([...pieces,recordChange(item,"Added")],dismissed.filter(p=>p.key!==item.key));
          reveal(item);
        }}>Restore {item.name}</button>)}
      </details>}
    </div>
    <div className="filters" role="group" aria-label="Filter decisions">
      {filters.map(label => {
        const count = pieces.filter(p => matches(p,label)).length;
        if (!count && filter !== label) return null;
        return <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
          {label} <b>{count}</b>
        </button>;
      })}
    </div>
    <div className="layout">
      <section id="decision-board" tabIndex={-1}><div className="flex boardlabel"><h2>Project decisions</h2>
        <progress aria-label="Decisions covered" value={pieces.length-open} max={pieces.length || 1}/>
        <span>{pieces.length-open} of {pieces.length}</span></div>
        {!!pieces.length && !visible.length && <button className="outline" onClick={() => setFilter("All")}>No matching decisions · Show all</button>}
        {visible.length>8 && <button className="link" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded ? "Collapse decision list" : "Show all "+visible.length+" decisions"}</button>}
        <div className="board">{visible.map((p,i) => {
          if (!expanded && i>=8 && p.key!==selected) return null;
          const answer = answers[p.key];
          const empty = unanswered(p,answers);
          const classes = ["piece", p.conflict && "conflicted", p.fork && !answer && "forkCard", !empty && !answer && "confirmed", empty && "empty", empty && p.type, answer && "resolved", p.key === selected && "selected"].filter(Boolean).join(" ");
          return <Fragment key={p.key}>
          {grouped && (!i || group(p)!==group(visible[i-1])) && <h3 className="decisionGroup">{group(p)}</h3>}
          <button id={"decision-" + pieces.indexOf(p)} className={classes} aria-pressed={p.key === selected} aria-controls="inspector" onClick={() => {
            moveTo(p);
          }}>
            <span className="mono">{number(pieces.indexOf(p))} / {answer ? "REVIEWED CLIENT ANSWER" : p.conflict ? "CONFLICT" : p.reply ? "REVIEW REPLY" : p.type.toUpperCase()}{p.fork && !answer && " · SCOPE FORK"}</span>
            <strong>{p.constraint && !answer ? "Constraint · " : ""}{p.name}</strong>
            {(answer || p.evidence.length > 0) && <small>{answer || p.evidence.map(e => "“"+e.quote+"”").join(" · ")}</small>}
          </button></Fragment>;
        })}</div>
      </section>
      {piece && <aside className="side" id="inspector" tabIndex={-1} aria-label={piece.name}><h2>Original request</h2><SourceQuote project={project} piece={piece}/>
        <details className="whyFinding" key={piece.key} open={!!piece.conflict}>
          <summary>{piece.reply?.reviewed ? "Reviewed with client" : piece.conflict ? "Conflicting instructions" : piece.fork ? "Scope Fork" : "Why this classification"}</summary>
          <p>{piece.reply?.reviewed ? "The accepted reply is included in the brief." : piece.conflict ? "Check the new wording against earlier instructions before confirming scope." : piece.fork ? "The same request supports two workflows with different costs." : piece.type==="confirmed" ? "The highlighted wording explicitly states this requirement." : piece.type==="missing" ? "The request leaves this decision open." : "The wording allows more than one interpretation."}</p>
        </details>
        <div className="question"><div className="tag">DECISION {number(index)} / {answers[selected] ? "CLIENT ANSWER" : piece.type === "confirmed" && !unanswered(piece,answers) ? "CONFIRMED" : "NEEDS CLARIFICATION"}</div>
          {unanswered(piece,answers) && blockerReason(piece) &&
            <p className="hint"><b>Estimation blocker</b> · {blockerReason(piece)}</p>}
          {piece.fork && piece.question && !piece.reply
            ? <ForkQuestion key={piece.key + piece.question} text={piece.question}/>
            : <h2>{piece.question || piece.name}</h2>}
          {!piece.reply?.reviewed && (piece.edit || !piece.evidence.some(e => e.quote === piece.why)) &&
            <p className="rationale">{piece.edit ?? piece.why}</p>}
          <Inspector key={selected} pieces={project.pieces} piece={piece} update={update}/>
        </div>
        <button className="link" onClick={()=>{
          changeFindings(pieces.filter(p=>p.key!==selected),[...dismissed,recordChange(piece,"Removed")]);
          setFilter("All");
        }}>Dismiss this finding</button>
        <div className="queue">
          <button type="button" className="link backToBoard" onClick={() => document.getElementById("decision-" + index)?.focus()}>
            Back to decision
          </button>
          {piece.reply?.reviewed && piece.answerDraft===undefined && (!queue.length || !next) &&
            <button className="primary" onClick={()=>next ? reveal(next) : brief()}>{next ? "Continue review" : "Go to brief"} →</button>}
          {queue.length > 0 && <>
          <button className="link" disabled={position <= 0} onClick={() => moveTo(queue[position-1])}>Previous open</button>
          <button className={position<0 ? "primary" : "link"} disabled={position === queue.length-1} onClick={() => moveTo(queue[position+1])}>Next open{position<0 && queue[0] ? " · "+queue[0].name : ""}</button>
          </>}
        </div>
      </aside>}
      <section className="questionList" aria-label="Client questions">
        {!!open && <details className="reviewtools questions"><summary>Edit client questions <span>{open} open</span></summary>
          {pending.map((p,i) => <Fragment key={p.key}>
            {(!i || priority(pending[i-1]) !== priority(p)) && <h3 className="decisionGroup">{priority(p)}</h3>}
            <div className="priorityRow">
              <select aria-label={"Priority for " + p.name} value={p.priority ?? "normal"}
                onChange={e=>update(p.key,{priority:e.target.value as Piece["priority"]})}>
                <option value="first">Ask first in group</option>
                <option value="normal">Normal priority</option>
                <option value="later">Ask last in group</option>
              </select>
              <label>{priority(p) === priorities[2] ? "Preference" : priority(p) === priorities[1] ? "Development" : "Blocker"} · {p.name}
                <textarea className="answer" value={p.question ?? ""} maxLength={500} onChange={e => update(p.key,{question:e.target.value})}
                  onBlur={e => {if (!e.target.value.trim()) update(p.key,{question:"Could you clarify " + p.name + "?"});}}/>
              </label>
              {blockerReason(p) && <p className="hint">{blockerReason(p)}</p>}
            </div>
          </Fragment>)}
        </details>}
        <div className="actions flex"><button className="outline" disabled={!open} onClick={copy}>Copy open questions</button><span role="status">{notice}</span></div>
      </section>
    </div>
  </>;
}
