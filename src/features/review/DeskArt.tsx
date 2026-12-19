export function DeskArt({brief=false}:{brief?:boolean}) {
  return <svg className="deskArt" aria-hidden="true" width="84" height="76" viewBox="0 0 88 80"
    fill="none" stroke="#203c33" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
    <g transform={brief?"rotate(-7 43 40)":"rotate(-12 43 40)"}>
      <rect x="13" y="11" width="48" height="60" rx="6" fill={brief?"#a09be6":"#ff986f"}/>
      <rect x="18" y="7" width="48" height="60" rx="6" fill="#fffaf0"/>
      <rect x="29" y="4" width="24" height="9" rx="3" fill="#ffda72"/>
      <path d="M27 23h28m-28 7h20" opacity=".6"/>
      {brief ? <>
        <path d="m26 40 3 3 5-6m-8 15 3 3 5-6" stroke="#337453"/>
        <path d="M40 41h14m-14 11h9"/>
      </> : <path d="M27 40h23m-23 10h29m-29 8h18" opacity=".45"/>}
    </g>
    {brief ? <g transform="rotate(31 65 47)">
      <rect x="59" y="14" width="13" height="48" rx="3" fill="#ffcf57"/>
      <path d="M59 25h13V16q0-3-3-3h-7q-3 0-3 3Z" fill="#ff956d"/>
      <path d="M59 61h13l-6.5 13Z" fill="#ffebce"/>
      <path d="M65 30v26m0 15h1"/>
    </g> : <>
      <path d="m61 56 16 15" strokeWidth="12"/>
      <path d="m61 56 16 15" stroke="#ffcd63" strokeWidth="7"/>
      <circle cx="49" cy="45" r="20" fill="#8fc4aa"/>
      <circle cx="49" cy="45" r="15" fill="#e3f6e6"/>
      <path d="M43 41v2m12-2v2m-10 5q4 5 8 0"/>
    </>}
    <path d="M71 12l4-6m1 11 7-2" stroke="currentColor"/>
  </svg>;
}
