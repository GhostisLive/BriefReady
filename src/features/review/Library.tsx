import type { ReactNode } from "react";

const actionPaths = {
  delete:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  resume:"M6 3h9l4 4v14H6zM14 3v5h5M10 12h5m-5 4h3",
  history:"M3 11a9 9 0 1 1 3 8M3 5v6h6m3-4v6l4 2",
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

export function FolderArt({id}:{id:string}) {
  const color=["#f4c35e","#98c8ac","#ffad82","#b8aff6"][id.charCodeAt(0)%4];
  return <svg width="52" height="48" viewBox="0 0 56 50" aria-hidden="true" stroke="#253e34" strokeWidth="1.6" strokeLinejoin="round">
    <path d="M4 40V9Q4 5 8 5h14l5 6h20q4 0 4 4v25Z" fill={color}/>
    <path d="M9 36V12l35-5 3 29Z" fill="#fffdf5"/>
    <path d="M14 15l23-3" opacity=".45"/>
    <path d="M4 41 2 22q0-3 3-3h46q3 0 3 3l-2 19q0 4-5 4H9q-5 0-5-4Z" fill={color}/>
    <path d="M21 29v2m14-2v2m-10 4q3 4 6 0" fill="none" strokeLinecap="round" strokeWidth="2"/>
  </svg>;
}

export function LibraryTitle() {
  return <div className="libraryTitle"><h1>My projects</h1></div>;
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
        <input type="search" placeholder="Search by name, request or brief" value={value} onChange={e=>onSearch(e.target.value)}/>
      </span>
    </label>
    {children}
  </div>;
}

export function SavedTime({created}:{created:number}) {
  const date = new Date(created);
  return <time dateTime={date.toISOString()}>{date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time>;
}
