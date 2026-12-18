"use client";

import { useRef, useState } from "react";
import results from "../../../fixtures/requests/evaluation-results.json";

export type Fixture = {text:string; labels:[string,string,string][]};

const {frozen,holdout,postFix} = results;
const omissions = new Set(frozen.omissions);
const filters = ["All","Correct","Omitted","Unsupported","Failures"] as const;

export default function Evaluation({fixtures}:{fixtures:Fixture[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter,setFilter] = useState<string>("All");
  const [query,setQuery] = useState("");
  const [opened,setOpened] = useState(false);
  const [limit,setLimit] = useState(12);
  const rows = opened ? fixtures.slice(0,frozen.requests).flatMap((fixture,index)=>
    fixture.labels.map(([quote,status,category])=>({
      request:index+1,quote,status,category,source:fixture.text,
      outcome:omissions.has((index+1)+" "+quote) ? "Omitted" : "Correct"
    }))) : [];
  const matching = rows.filter(row=>(filter==="All" || filter===row.outcome) &&
    [row.source,row.status,row.category,String(row.request)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const counts = [frozen.total,frozen.evidence,frozen.omissions.length,frozen.unsupported.length,frozen.failures];
  return <>
    <button className="link" onClick={()=>{setOpened(true);dialog.current?.showModal()}}>Extraction results</button>
    <dialog className="accountPanel evaluation" ref={dialog} aria-labelledby="resultsTitle">
      <div className="resultHeader"><h2 id="resultsTitle">Extraction results</h2>
        <button className="outline" onClick={()=>dialog.current?.close()}>Close</button>
      </div>
      {opened && <>
        <p>Recorded benchmark · {frozen.requests} synthetic requests · {frozen.providerRequests} provider calls</p>
        <div className="metrics">
          <div><strong>{frozen.recalled}/{frozen.explicit}</strong>Deliverables recalled</div>
          <div><strong>{frozen.evidence}/{frozen.total}</strong>Evidence matched</div>
          <div><strong>{frozen.unsupported.length}</strong>Unsupported deliverables</div>
        </div>
        <details><summary>How the benchmark was scored</summary>
          <p>Correct means the expected quote matched after normalising wording and checking source offsets. Status matched {frozen.status} labels and category matched {frozen.category}. The {frozen.omissions.length} misses were preferences where the extraction captured “modern” instead of “Keep it modern”.</p>
          <p>Target ≥90% deliverable recall and zero unsupported confirmations. These repeated templates ran through the local parser. Run {frozen.version}.</p>
        </details>
        <details className="runWarning"><summary>Independent test · {holdout.matched}/{holdout.total} checks · Rerun interrupted</summary>
          <p>Earlier run with unfamiliar wording. Each check requires a distinct finding with the expected classification.</p>
          {holdout.rows.map(row=><p key={row.domain}><b>{row.domain}</b> · {row.checks.length-row.missed.length}/{row.checks.length}
            {row.missed.length>0 && " · Missed "+row.missed.join(", ")}</p>)}
          <p><b>HTTP {postFix.interruption.status} · Provider rate limit</b></p>
          <p>The follow-up run completed {postFix.completed} of {postFix.expected} requests before the provider asked for a {postFix.interruption.retryAfter}-second wait. Resume after quota resets. Remaining requests are unscored.</p>
        </details>
        <h3>Frozen benchmark</h3>
        <div className="resultFilters" role="group" aria-label="Extraction outcomes">
          {filters.map((label,i)=><button key={label} className="outline" aria-pressed={filter===label}
            onClick={()=>{setFilter(label);setQuery("");setLimit(12)}}>{label} {counts[i]}</button>)}
        </div>
        {filter==="Unsupported" ? <p>{frozen.unsupported.join(" · ") || "No unsupported confirmed deliverables in this run."}</p>
        : filter==="Failures" ? <p>{frozen.errors.map(error=>JSON.stringify(error)).join(" · ") || "All 100 frozen requests completed. The independent rerun is reported separately."}</p>
        : <>
          <input type="search" aria-label="Search benchmark evidence" placeholder="Search evidence or category" value={query} onChange={event=>{setQuery(event.target.value);setLimit(12)}}/>
          <p role="status">{matching.length} matching checks</p>
          {matching.slice(0,limit).map(row=>{
            const start=row.source.indexOf(row.quote);
            return <article key={row.request+row.quote}>
              <span className="changeFlag" data-change={row.outcome}>{row.outcome}</span> Request {row.request} · {row.status} · {row.category}
              <p>{row.source.slice(0,start)}<mark className="active">{row.quote}</mark>{row.source.slice(start+row.quote.length)}</p>
            </article>;
          })}
          {matching.length>limit && <button className="outline" onClick={()=>setLimit(limit+12)}>Show more checks</button>}
        </>}
      </>}
    </dialog>
  </>;
}
