"use client";

import { Fragment, useState } from "react";
import { Answers, Piece, Project, openQuestions, unanswered } from "./project";

function SourceQuote({ project, piece }: { project: Project; piece: Piece }) {
  const spans = [...piece.evidence].sort((a,b) => a.start-b.start);
  const fragments = spans.map((span,index) => {
    const before = project.source.slice(index ? spans[index-1].end : 0, span.start);

    return <Fragment key={span.start}>{before}<mark className="active">{span.quote}</mark></Fragment>;
  });
  return <p className="quote">“{fragments}{project.source.slice(spans.at(-1)?.end ?? 0)}”</p>;
}

type Update = (key: string, patch: Partial<Piece>) => void;

function Inspector({ piece, update }: { piece: Piece; update: Update }) {
  const {key, fork, reply} = piece;
  const [value, setValue] = useState("");
  const [ack, setAck] = useState(false);
  const conflict = piece.conflict || (reply && (piece.evidence.some(e => /\b(no|not|only|must|never|without|exclude|omit|disable|add|include|enable)\b|\d/i.test(e.quote)) || !!piece.deliverable || !!fork ||
    /\b(no|never|instead|exclude|omit|without|cancel|remove|not)\b/i.test(reply.text)));
  const question = piece.question || "What should change about " + piece.name + "?";
  return <div className="reviewtools">
    <details><summary>Edit finding</summary>
      <form onSubmit={e => {
        e.preventDefault();
        const edit = String(new FormData(e.currentTarget).get("finding")).trim();
        setAck(false);
        if (edit && edit !== (piece.edit ?? piece.why)) update(key, {
          edit, type:"unclear", question, reviewed:false,
          reply:reply && {...reply, reviewed:false},
        });
      }}>
        <textarea className="answer" aria-label="Finding wording" name="finding" defaultValue={piece.edit ?? piece.why} required/>
        <button className="outline">Save as unresolved</button>
      </form>
    </details>
    {fork && <fieldset>
      <legend>Scope Fork · tentative only</legend>
      <p><b>A · {fork.first}</b><br/>{fork.firstImplication}</p>
      <p><b>B · {fork.second}</b><br/>{fork.secondImplication}</p>
      {["A","B","Something else","Not decided"].map(option =>
        <label key={option}><input type="radio" name="fork" checked={piece.selection === option} onChange={() => update(key,{selection:option})}/> {option}</label>)}
      {piece.selection === "Something else" && <textarea aria-label="Your interpretation" className="answer" value={piece.interpretation ?? ""} onChange={e => update(key,{interpretation:e.target.value})}/>}
    </fieldset>}
    {piece.conflict && !reply && <strong>Conflicting request evidence</strong>}
    {reply ? <>
      <h3>{reply.reviewed ? "Reviewed client reply" : "Review evidence"}</h3>
      <p>{reply.question}</p>
      <p>Original · {piece.evidence.map(e => e.quote).join(" / ") || "No quoted requirement"}</p>
      <p>Reply · {reply.text}</p>
      {conflict && <strong role="alert">Possible conflict with original request. Check both versions.</strong>}
      {!reply.reviewed && <>
        {conflict && <label><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)}/> I checked the original and resolved any conflict.</label>}
        <button disabled={!!conflict && !ack} className="primary fullwidth" onClick={() => update(key,{reply:{...reply, reviewed:true}})}>Accept reviewed reply</button>
      </>}
      <button className="link" onClick={() => {setValue(reply.text); setAck(false); update(key,{reply:undefined, reviewed:false});}}>Reopen this decision</button>
    </> : <form onSubmit={e => {
      e.preventDefault();
      if (value.trim()) update(key,{type:piece.type === "confirmed" ? "unclear" : piece.type, reviewed:false, question, reply:{question,text:value,reviewed:false}});
    }}>
      <textarea className="answer" aria-label="Client answer" placeholder="Enter the client's actual answer…" value={value} onChange={e => setValue(e.target.value)} required/>
      <button className="primary fullwidth" disabled={!value.trim()}>Review client answer</button>
    </form>}
  </div>;
}

export default function Assembly({ project, answers, selected, select, update, copy, brief, notice }: {
  project: Project; answers: Answers; selected: string; select: (key: string) => void;
  update: Update; copy: () => void; brief: () => void; notice: string;
}) {
  const { pieces } = project;
  const index = pieces.findIndex(p => p.key === selected);
  const piece = pieces[index];
  const pending = openQuestions(pieces, answers);
  const open = pending.length;
  const number = (i: number) => String(i+1).padStart(2,"0");
  return <>
    <div className="flex"><span className="eyebrow">The brief assembly</span><span className="mono muted">PROJECT / 001</span></div>
    <h1>What&apos;s missing<br/>from your project<span className="accent">?</span></h1>
    <p>{project.demo && open === 5 ? "A bakery website. Eight key project decisions. Five still need your client's input." :
      (project.demo ? "A bakery website. " : "") + pieces.length + " tracked scope items. " + open + " still need your client's input."}</p>
    <div className="layout">
      <section><div className="flex boardlabel"><span className="eyebrow">Your project structure</span><span className="mono">{pieces.length-open} / {pieces.length}</span></div>
        <div className="board">{pieces.map((p,i) => {
          const answer = answers[p.key];
          const empty = unanswered(p,answers);
          const classes = ["piece", i === 0 && p.type === "confirmed" && "wide", i > 0 && i === pieces.length-1 && "last", empty && "empty", answer && "resolved", p.key === selected && "selected"].filter(Boolean).join(" ");
          return <button key={p.key} className={classes} aria-pressed={p.key === selected} onClick={() => select(p.key)}>
            <span className="mono">{number(i)} / {answer ? "CLIENT ANSWER" : p.type.toUpperCase()}</span>
            <strong>{answer ? "✓ " : p.type === "missing" ? "+ " : ""}{p.name}{empty && p.type === "unclear" && " ?"}</strong>
            <small>{answer || p.evidence.map(e => "“"+e.quote+"”").join(" · ") || "Not provided"}</small>
          </button>;
        })}</div>
        <div className="legend"><span>■ Confirmed</span><span>▧ Unresolved</span><span>■ Client answer</span></div>
      </section>
      <aside className="side"><div className="eyebrow">Original request</div><SourceQuote project={project} piece={piece}/>
        <div className="question"><div className="tag">PIECE {number(index)} / {answers[selected] ? "CLIENT ANSWER" : piece.type === "confirmed" ? "CONFIRMED" : "NEEDS CLARIFICATION"}</div>
          <h2>{piece.question || piece.name}</h2><p className="rationale">{piece.edit ?? piece.why}</p>
          <Inspector key={selected} piece={piece} update={update}/>
          <div className="mono provenance">{answers[selected] ? "REVIEWED CLIENT ANSWER" : piece.type === "confirmed" ? "SOURCE-CONFIRMED · ORIGINAL WORDING" : "CLIENT QUESTION · DO NOT ASSUME"}</div>
        </div><p className="hint muted">Select a piece to inspect the original wording or record a clarification.</p>
      </aside>
    </div>
    {!!open && <details className="reviewtools"><summary>Edit client questions · blockers first</summary>
      {pending.map(p => <label key={p.key}>{p.preference ? "Preference" : "Blocker"} · {p.name}
        <textarea className="answer" value={p.question} maxLength={500} onChange={e => update(p.key,{question:e.target.value})}
          onBlur={e => {if (!e.target.value.trim()) update(p.key,{question:"Could you clarify " + p.name + "?"});}}/>
      </label>)}
    </details>}
    <div className="rule"/><div className="actions flex"><button className="outline" disabled={!open} onClick={copy}>Copy open questions</button><span role="status">{notice}</span><button className="primary" onClick={brief}>Open project brief →</button></div>
  </>;
}
