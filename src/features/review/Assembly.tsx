"use client";

import { Fragment, useState } from "react";
import { Answers, Piece, Project, unanswered } from "./project";

function SourceQuote({ project, piece }: { project: Project; piece: Piece }) {
  const spans = [...piece.evidence].sort((a,b) => a.start-b.start);
  const fragments = spans.map((span,index) => {
    const before = project.source.slice(index ? spans[index-1].end : 0, span.start);

    return <Fragment key={span.start}>{before}<mark className="active">{span.quote}</mark></Fragment>;
  });
  return <p className="quote">“{fragments}{project.source.slice(spans.at(-1)?.end ?? 0)}”</p>;
}

function AnswerForm({ saved, record }: { saved?: string; record: (answer?: string) => void }) {
  const [value, setValue] = useState(saved || "");
  return <form onSubmit={event => { event.preventDefault(); if (value.trim()) record(value.trim()); }}>
    <textarea className="answer" aria-label="Client answer" placeholder="Enter the client's actual answer…" value={value} onChange={e => setValue(e.target.value)} required />
    <button className="primary fullwidth" disabled={!value.trim()}>{saved ? "Update" : "Complete"} this piece →</button>
    {saved && <button type="button" className="link" onClick={() => record()}>Reopen this decision</button>}
  </form>;
}

export default function Assembly({ project, answers, selected, select, record, copy, brief, notice }: {
  project: Project; answers: Answers; selected: string; select: (key: string) => void;
  record: (answer?: string) => void; copy: () => void; brief: () => void; notice: string;
}) {
  const { pieces } = project;
  const index = pieces.findIndex(p => p.key === selected);
  const piece = pieces[index];
  const open = pieces.filter(p => unanswered(p, answers)).length;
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
          <h2>{piece.question || piece.name}</h2><p className="rationale">{piece.why}</p>
          {piece.type !== "confirmed" && <AnswerForm key={selected+":"+String(answers[selected])} saved={answers[selected]} record={record}/>}
          <div className="mono provenance">{answers[selected] ? "MANUALLY RECORDED · REVIEW REQUIRED" : piece.type === "confirmed" ? "SOURCE-CONFIRMED · ORIGINAL WORDING" : "CLIENT QUESTION · DO NOT ASSUME"}</div>
        </div><p className="hint muted">Select a piece to inspect the original wording or record a clarification.</p>
      </aside>
    </div><div className="rule"/><div className="actions flex"><button className="outline" disabled={!open} onClick={copy}>Copy open questions</button><span role="status">{notice}</span><button className="primary" onClick={brief}>Open project brief →</button></div>
  </>;
}
