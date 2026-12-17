import type { ReactNode } from "react";

const actionPaths = {
  delete:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  resume:"M4 12h16m-7-7 7 7-7 7",
  rename:"m4 16 12-12a2 2 0 0 1 3 3L7 19l-4 1zM14 6l4 4M12 20h9",
  duplicate:"M9 9h12v12H9zM5 15H3V3h12v2",
  archive:"M3 4h18v5H3zM5 9v11h14V9m-9 4h4",
  compare:"M3 5h7v14H3zM14 5h7v14h-7z"
};

export function ActionIcon({action}:{action:keyof typeof actionPaths}) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={actionPaths[action]}/>
  </svg>;
}

export function LibraryTitle() {
  return <div className="libraryTitle">
    <svg width="30" height="30" viewBox="0 0 24 24" fill="#f6d66c" stroke="#253e34" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 6a2 2 0 0 1 2-2h6l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>
    </svg>
    <h1>My projects</h1>
  </div>;
}

export function LibraryFilters({label,value,onSearch,children}:{
  label:string; value:string; onSearch:(query:string)=>void; children:ReactNode;
}) {
  return <div className="libraryFilters">
    <label>{label}
      <span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input type="search" placeholder="Search…" value={value} onChange={e=>onSearch(e.target.value)}/>
      </span>
    </label>
    {children}
  </div>;
}

export function SavedTime({created}:{created:number}) {
  const date = new Date(created);
  return <time dateTime={date.toISOString()}>{date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time>;
}
