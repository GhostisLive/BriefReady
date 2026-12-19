const paths = {
  puzzle: "M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 0 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 1 0-6Z",
  brief: "M5 3h10l4 4v14H5Z M14 3v5h5 M9 12h6m-6 4h4",
  review: "M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4 M8 12l3 3 5-6",
  copy: "M9 9h11v12H9Z M5 15H3V3h11v2",
  link: "M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2 M14 10a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2",
};

export function ActionMark({kind}:{kind:keyof typeof paths}) {
  return <svg aria-hidden="true" className="actionMark" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d={paths[kind]}/>
  </svg>;
}
