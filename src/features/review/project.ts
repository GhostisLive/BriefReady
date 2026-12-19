import { checklistWording, deferredScope, parseDraft } from "../../lib/domain/brief";
import { fixture, sample } from "./example";
import { requestClauses } from "../../lib/domain/conversation";

type RequirementVersion = {
  change:"Added"|"Removed"|"Modified"|"Reopened"|"Accepted";
  wording:string;
  previous?:string;
  approvalLost?:boolean;
  checklistRemoved?:boolean;
};

export type Piece = {
  versions?: RequirementVersion[];
  category?: ReturnType<typeof parseDraft>["findings"][number]["category"];
  development?: boolean;
  priority?: "first" | "normal" | "later";
  history?: NonNullable<Piece["reply"]>[];
  relatedHistory?: {text:string; question:string}[];
  findingDraft?: string;
  answerDraft?: string;
  statement?: string; deliverable?: boolean; constraint?: boolean; preference?: boolean; reviewed?: boolean; conflict?: boolean;
  fork?: ReturnType<typeof parseDraft>["findings"][number]["fork"];
  selection?: string; edit?: string;
  questionId?: string;
  affected?: string[];
  skippedLinks?: string[];
  revision?: {text:string; question:string};
  reply?: { questionId?:string; affectedFindingIds?:string[]; text: string; question: string; reviewed: boolean };
  key: string; name: string; type: "confirmed" | "unclear" | "missing";
  why: string; question?: string; evidence: readonly { quote: string; start: number; end: number }[];
};
export type Project = { assumptions?: string; dismissed?: Piece[]; title: string; overview: string; source: string; pieces: Piece[]; demo: boolean };
export type Answers = Record<string, string>;

export const example: Project = {
  title: "Bakery website", overview: "Develop a new website for the client's bakery.", source: sample, demo: true,
  pieces: fixture.map(p => ({
    ...p, deliverable: p.type === 'confirmed', preference: p.key === 'style', evidence: "quote" in p ? [{ quote: p.quote, start: sample.indexOf(p.quote), end: sample.indexOf(p.quote) + p.quote.length }] : [],
  })),
};

function bookingExample(title: string, overview: string, request: string, name: string,
  question: string, fork: NonNullable<Piece["fork"]>): Project {
  const source = overview + " " + request;
  return {
    title, overview, source, demo: true,
    pieces: [
      {key:"site", name:title, type:"confirmed", deliverable:true, why:overview,
        evidence:[{quote:overview, start:0, end:overview.length}]},
      {key:"flow", name, type:"unclear", question, fork, why:"The request leaves the confirmation process open.",
        evidence:[{quote:request, start:overview.length + 1, end:source.length}]},
      {key:"deadline", name:"Launch date", type:"missing", why:"No date was supplied.",
        question:"When should the site launch, and in which time zone?", evidence:[]},
    ],
  };
}

export const examples = [
  example,
  bookingExample("Clinic website", "Build a clinic website with a contact form.", "Let patients book appointments.",
    "Appointment booking", "What happens after a patient chooses a time?", {
      first:"Request a time", firstImplication:"Staff review requests and confirm by phone.",
      second:"Reserve a slot", secondImplication:"Check live availability and confirm immediately.",
    }),
  bookingExample("Training portal", "Build a course catalogue for our school.", "Let students enrol in classes.",
    "Class enrolment", "When is a student guaranteed a place?", {
      first:"Apply for approval", firstImplication:"Teachers review applications before confirming places.",
      second:"Enrol instantly", secondImplication:"Check capacity and update the class roster immediately.",
    }),
  bookingExample("Hotel reservations", "Build a hotel website with a room gallery.", "Let guests book rooms.",
    "Room booking", "How should the hotel confirm a room?", {
      first:"Request dates", firstImplication:"Reception checks availability and replies by email.",
      second:"Confirm online", secondImplication:"Check the room inventory and reserve dates immediately.",
    }),
  bookingExample("Freight tracking", "Create a shipment dashboard.", "Let customers track deliveries.",
    "Delivery tracking", "How often should shipment locations update?", {
      first:"Milestone updates", firstImplication:"Show the latest scan from each depot.",
      second:"Live map", secondImplication:"Connect to vehicle location data and refresh the route.",
    }),
  bookingExample("Online shop", "Create a shop with a product catalogue.", "Let customers reserve items.",
    "Item reservations", "How should a reservation affect available stock?", {
      first:"Send an enquiry", firstImplication:"Staff check stock before confirming the request.",
      second:"Hold stock", secondImplication:"Reduce available inventory and release expired holds.",
    }),
];

function findingTitle(f: ReturnType<typeof parseDraft>["findings"][number]) {
  const topic = f.topic?.trim() || f.category;
  const labels: Record<string,string> = {
    acceptance:"Criteria for sign-off", scope:"First-release features", timing:"Delivery schedule",
    delivery:"Target delivery date", dependencies:"Content and system access",
    dependency:"Content and system access", assets:"Client-supplied assets", content:"Content ownership",
    budget:"Project budget", preference:"Visual direction", constraint:"Project limits",
  };
  const generic = /^(project|deliverables?|project scope)$/i.test(topic);
  const wording = generic ? f.evidence[0]?.quote || "Required deliverables" : topic;
  const clean = wording.trim().replace(/[.!?]+$/, "");
  if (Object.hasOwn(labels,clean.toLowerCase())) return labels[clean.toLowerCase()];
  const repeatsSource = f.statement.toLowerCase().startsWith(clean.toLowerCase());
  if (repeatsSource && f.category === "timing") return f.status === "confirmed" ? "Delivery date" : "Target delivery window";
  if (repeatsSource && f.category === "preference") return "Visual direction";
  if (repeatsSource && f.category === "constraint" && /budget/i.test(clean)) return "Project budget";
  const subject = clean
    .replace(/^(?:we (?:need|want)|please|(?:visitors|customers|patients|users|members) (?:should be able to|can)) /i,"")
    .replace(/^(?:build|create|add|include|show|display|publish|view) /i,"")
    .replace(/^(?:an?|the) /i,"");
  const booking = /^(?:(?:let|allow) \w+ (?:to )?)?book (classes|workshops|courses|appointments)$/i.exec(subject);
  if (booking) return booking[1].replace(/(class)es$|s$/i,"$1").replace(/^./,c=>c.toUpperCase()) + " booking";
  if (/^(?:register|sign up) for classes$/i.test(subject)) return "Class registration";
  const title = (subject || clean || f.category).replace(/^./,c=>c.toUpperCase());
  return title.length <= 48 ? title : title.slice(0,48).replace(/\s+\S*$/,"") + "…";
}

export function partialProject(source:string):Project | undefined {
  if(source.length>10000) return;
  const pieces:Piece[]=requestClauses(source).slice(0,30).map(({quote,start,end,question,category},i)=>({
    key:"local-"+i, name:quote.length>64 ? quote.slice(0,61)+"…" : quote,
    type:"unclear",category,question,statement:quote,evidence:[{quote,start,end}],
    why:"Local excerpt. Check the wording and confirm the scope with the client."
  }));
  if(pieces.length) return {title:"Partial draft · Review against the original request",source,overview:source,pieces,demo:false};
}

export function projectTitle(source:string,fallback:string) {
  const subject=source.match(/\b(?:website|site|app|portal|platform|store) for (?:our |my |a |an |the )?([\p{L}\d&'-]+(?: [\p{L}\d&'-]+){0,5}?)(?=[.!?,;\n]|$| (?:with|that|and|where|to)\b)/iu);
  const name=subject ? subject[1]+" "+subject[0].split(" ")[0] :
    fallback.replace(/^(?:hi,? )?(?:please )?(?:we (?:need|want)|build|create|design|add|provide|include) (?:an? |the )?/i,"").replace(/[.!?]$/,"");
  if(!subject && (!name.includes(" ") || name===fallback.replace(/[.!?]$/,""))) return fallback.replace(/[.!?]$/,"");
  return name.charAt(0).toUpperCase()+name.slice(1,64);
}

export function scopePhase(piece:Piece) {
  const wording=piece.reply?.reviewed ? piece.reply.text : piece.statement || piece.evidence.map(e=>e.quote).join(" ");
  if(piece.conflict || piece.constraint || piece.category==="timing" || piece.category==="dependency") return;
  const deferred=deferredScope(wording);
  if(deferred) return deferred;
  if(piece.deliverable && (piece.type==="confirmed" || piece.reply?.reviewed) && candidate(piece)) return "Required";
}

export function liveProject(source: string, response: unknown): Project {
  const payload=response && typeof response==="object" && "estimation" in response
    ? Object.fromEntries(Object.entries(response).filter(([key])=>key!=="estimation")) : response;
  const data = parseDraft([{ id: "request", kind: "request", text: source }], payload);
  if (!data.findings.length) throw new Error("No project decisions were found. Add more detail and try again.");
  const event = /^(?:hi,? )?(?:we['’]re|we are) organi[sz]ing (?:an? )?(?:[\w-]+ ){0,4}?((?:music |film |food |art )?(?:festival|concert|conference|event)) and need a website\b/i.exec(source.trim());
  return {
    title: event ? event[1].replace(/\b\w/g,letter=>letter.toUpperCase()) + " Website" : projectTitle(source,data.findings.find(f=>f.status==="confirmed" && f.category==="deliverable" &&
      f.statement.length <= 64 && !f.statement.includes("\n"))?.statement || "Client project"), overview: source, source, demo: false,
    pieces: data.findings.map(f => {
      const question = data.questions.find(q => q.id === f.questionId);
      const name = findingTitle(f);
      return {
      key: "finding-" + f.id, questionId:f.questionId ?? undefined, statement: f.statement, fork: f.fork, conflict: f.conflict, deliverable: f.category === "deliverable",
      constraint: f.category === "constraint" && f.status === "confirmed",
      category:f.category, preference: (question?.category ?? f.category) === "preference", name, type: f.status,
      development: /\b(?:alerts?|notification (?:routing|channel)|file format|implementation|delivery channel|sorting|pagination)\b/i.test(name)
        || (f.category === "scope" && /^(?:how|where|who should receive)\b/i.test(question?.text ?? "")),
      evidence: f.evidence, why: f.statement, question: question?.text,
      };
    }),
  };
}

export const unanswered = (p: Piece, answers: Answers) => p.type !== "confirmed" && !answers[p.key];
export const priorities = ["Estimation blockers", "Development decisions", "Preferences"] as const;

export function priority(p: Piece) {
  if (p.conflict || p.fork || p.category==="dependency") return priorities[0];
  if (p.preference) return priorities[2];
  if (p.development) return priorities[1];
  return priorities[0];
}

export function estimation(pieces:Piece[],answers:Answers) {
  const pending=openQuestions(pieces,answers);
  const blockers=pending.filter(p=>priority(p)===priorities[0]).map(p=>({
    requirementId:p.key.replace(/^finding-/,""),name:p.name,
    category:p.category ?? "scope",reason:blockerReason(p),question:p.question,
    affectedIds:automaticLinks({...p,answerDraft:""},pieces).map(id=>id.replace(/^finding-/,"")),
  }));
  return {ready:pieces.length>0 && blockers.length===0,total:pieces.length,unresolved:pending.length,
    blockerCount:blockers.length,blockers};
}

export function decisionProgress(pieces: Piece[]) {
  const answers = Object.fromEntries(pieces.flatMap(p => p.reply?.reviewed ? [[p.key,p.reply.text]] : []));
  const pending = openQuestions(pieces,answers);
  const total = pieces.length;
  return {total, covered:total-pending.length, blockers:pending.filter(p=>priority(p)===priorities[0]).length};
}

export function projectProgress(project:Project) {
  return decisionProgress(project.pieces);
}

export function readiness(open: Piece[]) {
  return open.some(piece => priority(piece) === priorities[0])
    ? "Resolve blockers before estimating"
    : "Ready to estimate";
}

export function blockerProgress(open: Piece[]) {
  const count = open.filter(p=>priority(p)===priorities[0]).length;
  return count === 1 ? "1 estimation blocker" : count + " estimation blockers";
}

export function blockerReason(p: Piece) {
  if (p.conflict) return "Conflicting instructions change which work to price.";
  if (priority(p)!==priorities[0]) return "";
  if (p.fork) return "The alternatives require different implementation work.";
  switch (p.category ?? p.key) {
    case "deadline": case "timing": return "The schedule determines staffing and rush costs.";
    case "budget": case "constraint": return "Constraints determine which options fit the estimate.";
    case "content": case "dependency": return "Ownership and access determine external effort and lead time.";
    case "acceptance": return "Completion criteria determine testing and revision effort.";
    default: return "The answer determines what work to include in the estimate.";
  }
}

const opposingPolicies=[
  [/\b(?:pay (?:on|at) (?:pickup|collection|delivery)|cash only|offline payments?)\b/,/\b(?:prepay\w*|pay (?:upfront|in advance|online)|online payments? (?:required|mandatory)|payment before (?:pickup|collection|delivery))\b/],
  [/\b(?:phase (?:2|two)|after launch|later release|can wait|post.launch)\b/,/\b(?:day (?:one|1)|at launch|first release|from the start|phase (?:1|one))\b/],
  [/\b(?:without (?:registering|creating an account)|no account needed|guest access|guest checkout)\b/,/\b(?:account is mandatory|account required|sign[ -]?in (?:is )?required|must (?:register|sign in|log in)|members only)\b/],
  [/\b(?:auto.confirm\w*|confirmed immediately|instant approval|without human intervention)\b/,/\b(?:needs? approval|staff must approve|pending approval|manual review|approved by staff)\b/],
];

function policyChange(old:string,next:string) {
  return opposingPolicies.some(([a,b])=>a.test(old)&&b.test(next) || b.test(old)&&a.test(next));
}

export function revisionWarnings(piece:Piece,value:string) {
  const previous=piece.reply?.reviewed ? piece.reply : piece.history?.findLast(r=>r.reviewed);
  if(!previous || !value.trim()) return [];
  const clean=(s:string)=>s.trim().toLowerCase().replace(/[.!?]+$/,"");
  const old=clean(previous.text), next=clean(value);
  if(old===next) return [];
  const incompatible=[
    [/\b(?:guests? (?:can|may)|without (?:an account|signing in)|guest checkout)\b/,/\b(?:login required|sign.in required|must (?:log in|sign in|register)|registered users only)\b/],
    [/\b(?:offline|without (?:internet|a connection))\b/,/\b(?:online only|active connection|requires internet)\b/],
    [/\b(?:keep forever|indefinitely)\b/,/\b(?:expire|delete|purge) after\b/],
    [/\b(?:public|open to everyone|anyone)\b/,/\b(?:members only|private|staff only|restricted access)\b/],
    [/\b(?:free of charge|at no cost|complimentary)\b/,/\b(?:charge a fee|paid|payment required)\b/],
    [/\b(?:instantly|automatically|instant confirmation)\b/,/\b(?:staff review|manual approval|manually)\b/],
    [/\b(?:anonymous|anonymously)\b/,/\b(?:full name|verified identity|real name)\b/],
  ].some(([a,b])=>(a.test(old)&&b.test(next)) || (b.test(old)&&a.test(next)));
  const negative=/\b(?:no|not|never|without|remove|exclude|cancel|disable|omit|don['’]t)\b/;
  const change=/\b(?:daily|weekly|monthly|yearly|manual|automatic|annually|\d+(?:[.,]\d+)?)\b/g;
  const before=old.match(change) ?? [], after=new Set(next.match(change) ?? []);
  const warnings:string[]=[];
  if(incompatible || policyChange(old,next) || negative.test(old)!==negative.test(next) || (before.length && after.size && before.some(word=>!after.has(word))))
    warnings.push("Possible contradiction with the accepted reply. Check the changed terms.");
  if(!/^(?:no|do not|don['’]t|never)\b/.test(next) &&
    (/\b(?:also|additionally|in addition|extra|new|plus)\b/.test(next) ||
     /\b(?:add|include|build|create)\b/.test(next) && !/\b(?:add|include|build|create)\b/.test(old)))
    warnings.push("Possible scope expansion. Review cost and delivery changes before accepting.");
  return warnings;
}

function subject(value:string) {
  return value.toLowerCase().replace(/\b(?:payments?|checkout|prepay|pay)\b/g,"payment")
    .replace(/\b(?:bookings?|reservations?)\b/g,"booking")
    .replace(/\b(?:sign[ -]?in|login|accounts?|registration|register)\b/g,"account")
    .replace(/\b(?:approvals?|approve|approved|confirmations?)\b/g,"approval");
}

export function automaticLinks(piece:Piece,pieces:Piece[]) {
  const name=piece.name.trim().toLowerCase();
  const value=piece.answerDraft?.toLowerCase() ?? "";
  const mentions=(s:string,phrase:string)=>phrase.length>=5 && (" "+subject(s).replace(/[^\p{L}\p{N}]+/gu," ")+" ").includes(" "+subject(phrase)+" ");
  const linked=new Set([piece.key,...(piece.affected ?? [])]);
  const targets=pieces.filter(p=>p.key!==piece.key && !piece.skippedLinks?.includes(p.key));
  for(const p of targets) {
    const sharedSubject=subject(p.name).match(/\b(?:payment|account|booking|approval)\b/g)?.some(term=>mentions(value,term));
    const contradiction=p.reply?.reviewed && (mentions(value,p.name.toLowerCase()) ||
      sharedSubject && policyChange(p.reply.text.toLowerCase(),value)) &&
      revisionWarnings(p,value).some(w=>w.startsWith("Possible contradiction"));
    if(contradiction || (piece.questionId && p.questionId===piece.questionId) ||
      (/\b(?:remove|exclude|cancel|replace|disable|drop|omit)\b/.test(value) && mentions(value,p.name.trim().toLowerCase()))) linked.add(p.key);
  }
  // Traverse prerequisites from changed work to dependants. Visited keys stop cycles.
  const dependencies=targets.map(p=>({p,requirements:[...p.evidence.map(e=>e.quote),p.reply?.reviewed?p.reply.text:""]
    .flatMap(text=>text.toLowerCase().split(/\b(?:depends? on|requires?|only after|relies on|cannot (?:start|proceed) until|is blocked by|once|needs? access to|is triggered by|is contingent on|can['’]t start until|must wait for)\b/).slice(1))}));
  for(const key of linked) {
    const title=key===piece.key?name:pieces.find(p=>p.key===key)?.name.trim().toLowerCase();
    if(!title) continue;
    for(const {p,requirements} of dependencies)
      if(!linked.has(p.key) && requirements.some(part=>mentions(part,title))) linked.add(p.key);
  }
  return targets.filter(p=>linked.has(p.key) && !piece.affected?.includes(p.key) &&
    !(piece.questionId && p.questionId===piece.questionId)).map(p=>p.key);
}

export function affectedKeys(piece: Piece, pieces: Piece[]) {
  const automatic=automaticLinks(piece,pieces);
  return pieces.filter(p => p.key === piece.key || automatic.includes(p.key) || piece.affected?.includes(p.key) ||
    (piece.questionId && p.questionId === piece.questionId)).map(p => p.key);
}

function rank(p: Piece) {
  const group = p.conflict || p.fork ? 0 : priorities.indexOf(priority(p))+1;
  return group * 3 + (p.priority === "first" ? 0 : p.priority === "later" ? 2 : 1);
}

export function openQuestions(pieces: Piece[], answers: Answers) {
  return pieces.filter(p => unanswered(p, answers)).sort((a,b) => rank(a) - rank(b));
}

export function candidate(p: Piece) {
  if (p.preference || p.conflict || p.edit) return;
  if (p.reply?.reviewed && (p.deliverable || p.fork)) {
    const {reply} = p;
    if (reply.questionId && reply.questionId !== (p.questionId ?? p.key)) return;
    if (reply.affectedFindingIds && !reply.affectedFindingIds.includes(p.key)) return;
    const text = reply.text.trim();
    if (!checklistWording(text) || /\b(no|not|never|without|remove|omit|exclude|disable|cancel|don’t|don't)\b/i.test(text)) return;
    if (!/^(?:please )?(?:build|create|publish|design|implement|add|include|provide|collect|send|display|show|allow|support|enable|reserve|request|track|integrate|deliver|generate|export|accept|process|hold|confirm)\s+[a-z]/i.test(text)) return;
    const context = [p.name,...p.evidence.map(e=>e.quote),p.fork?.first,p.fork?.second].join(" ").toLowerCase();
    const booking = /\b(?:book(?:ing|ings|ed)?|appointments?|reserv(?:e|ations?))\b/i;
    if (booking.test(context) && (booking.test(text) || /\b(?:slots?|times?|availability)\b/i.test(text))) return text;
    const words = context.match(/[a-z]{4,}/g) ?? [];
    const answer = new Set(text.toLowerCase().split(/[^a-z]+/));
    if (words.some(word=>!/^(?:build|create|include|please|should|with|website|want|need|show|allow|clients|customers|users|have|able)$/.test(word)
      && answer.has(word))) return text;
    return;
  }
  if (p.deliverable && p.type === "confirmed" && !p.reply) {
    const wording = p.statement ?? p.evidence.map(e => e.quote).join(" ");
    if (checklistWording(wording)) return wording;
  }
}

export function checklist(pieces: Piece[]) {
  return pieces.filter(p => p.reviewed && candidate(p))
    .map(p => "- [ ] " + candidate(p)).join("\n");
}

function groupedQuestions(pieces: Piece[], render: (p: Piece, i: number) => string) {
  return pieces.map((p,i) => {
    const heading = !i || priority(pieces[i-1]) !== priority(p) ? priority(p) + "\n" : "";
    return heading + render(p,i);
  }).join("\n\n");
}

export const questions = (pieces: Piece[]) => groupedQuestions(pieces,(p,i) => (i+1) + ". " + p.question);

export function clarificationDocument(title:string,open:Piece[]) {
  return [title+" — Client questions","Please reply below each question. Start with the items that affect the estimate.",
    groupedQuestions(open,(p,i)=>[String(i+1)+". "+p.name,p.question,"Your answer ____________________________________"].join("\n"))].join("\n\n");
}

export function compose(project: Project, answers: Answers) {
  const open = openQuestions(project.pieces, answers);
  const confirmed = project.pieces.filter(p => p.type === "confirmed" && !p.conflict && !p.reply);
  const answered = project.pieces.filter(p => answers[p.key]);
  const restrictions = confirmed.filter(p => p.constraint);
  const excluded = restrictions.filter(p => /^(no |without |exclude|omit |do not |never |out of scope)/i.test(p.statement?.trim() ?? ""));
  const constraints = restrictions.filter(p=>!excluded.includes(p)).map(p => "• " + p.statement);
  const dependencies = confirmed.filter(p=>p.category==="dependency");
  const clientOwned = dependencies.filter(p=>/\b(client|we will|we'll|we provide|our team)\b/i.test(p.statement ?? ""));
  const external = dependencies.filter(p=>!clientOwned.includes(p));
  const deferred=confirmed.filter(p=>["Optional","Future phase"].includes(scopePhase(p) ?? ""));
  const scope = confirmed.filter(p => !p.constraint && !dependencies.includes(p) && !deferred.includes(p)).map(p => {
    const quotes = p.evidence.map(e => "“" + e.quote + "”").join(" ");
    return `• ${p.name}\n  ${quotes}`;
  });
  const replies = answered.map(p => `• ${p.name} — ${answers[p.key]}`);
  const decisions = groupedQuestions(open, (p, i) => {
    const phase=scopePhase(p);
    const context = p.category === "timing" || p.category === "constraint" || /budget|deadline/i.test(p.name)
      ? p.evidence.map(e => "   Client wording — “" + e.quote + "”\n").join("") : "";
    return `${i + 1}. ${p.name}${phase ? " ("+phase+")" : ""}${p.edit ? " (draft: " + p.edit + ")" : ""} — To be confirmed\n${context}   ${p.question}`;
  });
  const blockers=open.filter(p=>priority(p)===priorities[0]);
  return [
    project.demo ? `${project.title} — Project brief\nDraft for review` : "Project brief\nDraft for review",
    project.demo ? "Project overview" : "Original request",
    project.overview,
    "Estimation readiness",
    !project.pieces.length ? "No active decisions to estimate." : blockers.length ?
      "Blocked by "+blockers.length+" of "+project.pieces.length+" decisions. Resolve "+blockers.map(p=>p.name).join(", ")+"." :
      "Ready to estimate. "+open.length+" remaining questions.",
    "Confirmed scope",
    scope.join("\n\n") || "No scope confirmed yet.",
    ...(deferred.length ? ["Outside the current estimate",deferred.map(p=>"• "+scopePhase(p)+" — "+p.name).join("\n")] : []),
    ...(excluded.length ? ["Exclusions", excluded.map(p=>"• "+p.statement).join("\n")] : []),
    ...(clientOwned.length ? ["Client responsibilities", clientOwned.map(p=>"• "+p.statement).join("\n")] : []),
    ...(project.assumptions?.trim() ? ["Assumptions to confirm", project.assumptions.trim()] : []),
    ...(external.length ? ["Dependencies", external.map(p=>"• "+p.statement).join("\n")] : []),
    ...(constraints.length ? ["Confirmed constraints", constraints.join("\n")] : []),
    ...(replies.length ? ["Client answers", replies.join("\n")] : []),
    "Open decisions and client questions",
    decisions || "All tracked questions have been answered.",
  ].join("\n\n");
}

export function recordChange(p:Piece,change:RequirementVersion["change"],prior?:Piece):Piece {
  const wording=(item:Piece)=>item.reply?.text || item.edit || item.statement || item.question || item.name;
  const entry={change,wording:wording(p),previous:prior && wording(prior),
    approvalLost:!!prior?.reply?.reviewed && !p.reply?.reviewed,
    checklistRemoved:!!prior?.reviewed && !p.reviewed};
  return {...p,versions:[...(p.versions ?? []),entry]};
}

export function updatePieces(pieces: Piece[], key: string, patch: Partial<Piece>) {
  const reply = patch.reply;
  const submitting = "answerDraft" in patch && reply && !reply.reviewed;
  const reopening = "reply" in patch && !reply;
  const source=pieces.find(p=>p.key===key);
  const affected=new Set(submitting ? reply.affectedFindingIds : reopening ? source?.reply?.affectedFindingIds : []);
  if(source && (reopening || submitting)) {
    for(const id of affectedKeys({...source,answerDraft:reply?.text ?? ""},pieces)) affected.add(id);
  }
  return pieces.map(p => {
    if (p.key === key) {
      const next = {...p,...patch};
      if (p.reply && (reopening || submitting)) next.history = [...(p.history ?? []),p.reply];
      if (submitting) next.skippedLinks=undefined;
      if (reply?.reviewed) next.conflict = false;
      const previous = next.history?.findLast(version => version.reviewed);
      if (submitting && previous && previous.text !== reply.text) next.conflict = true;
      if(reopening || submitting) {
        next.type="unclear";
        next.reviewed=false;
        if(reply) next.reply={...reply,affectedFindingIds:[...affected]};
      }
      if(reopening) return recordChange(next,"Reopened",p);
      if(reply?.reviewed) return recordChange(next,"Accepted",p);
      if(submitting || ("edit" in patch && p.edit!==patch.edit)) return recordChange(next,"Modified",p);
      return next;
    }
    if (!affected.has(p.key)) return p;
    return recordChange({...p, type:"unclear" as const, reviewed:false, conflict:true,
      why:"Reopened because “"+source?.name+"” "+(reopening?"was reopened":"has a new reply")+". "+
        (source?.affected?.includes(p.key) ? "You linked these decisions." :
        source?.questionId && source.questionId===p.questionId ? "They share the same client question." :
        reply && revisionWarnings(p,reply.text).some(w=>w.startsWith("Possible contradiction")) ? "The new wording may contradict the earlier answer." :
        "A linked prerequisite or scope decision may have changed."),
      question:p.question || "What should change about " + p.name + "?",
      relatedHistory:p.revision ? [...(p.relatedHistory ?? []),p.revision] : p.relatedHistory,
      revision:reply ? {text:reply.text,question:reply.question} : undefined,
      history:p.reply ? [...(p.history ?? []),p.reply] : p.history,
      reply:undefined},"Reopened",p);
  });
}

// Only suggest matches. The reviewer decides which findings should reopen.
export function suggestAffected(reply:string,pieces:Piece[],linked:string[]) {
  const words=(text:string)=>new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(w=>w.length>=3 && !/^(the|this|that|with|from|and|but|for|add|include|please|should|must|will|not|need|our|can|only|new|page|website|show|use|remove|also|have|are|all)$/.test(w)));
  const aliases=new Map([
    ["refunds","refund"],["reimburse","refund"],["reimbursement","refund"],
    ["reservations","booking"],["reservation","booking"],["bookings","booking"],
    ["payments","payment"],["checkout","payment"],["invoices","invoice"],
    ["notifications","notification"],["alerts","notification"],["alert","notification"],
    ["approvals","approval"],["approve","approval"],["exports","export"],
  ]);
  const canonical=(word:string)=>aliases.get(word) ?? word;
  const tokens=new Set([...words(reply)].map(canonical));
  return pieces.filter(p=>!linked.includes(p.key)).flatMap(p=>{
    const title=words(p.name);
    const terms=words([p.name,...p.evidence.map(e=>e.quote)].join(" "));
    const matches=[...terms].filter(w=>tokens.has(canonical(w)));
    return matches.length>=2 || (matches.length===1 && title.has(matches[0]) && matches[0].length>=5)
      ? [{piece:p,matches}] : [];
  }).sort((a,b)=>b.matches.length-a.matches.length).slice(0,3);
}
