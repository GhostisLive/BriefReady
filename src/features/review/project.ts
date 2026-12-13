import { checklistWording, parseDraft } from "../../lib/domain/brief";
import { fixture, sample } from "./example";

export type Piece = {
  findingDraft?: string;
  answerDraft?: string;
  statement?: string; deliverable?: boolean; preference?: boolean; reviewed?: boolean; conflict?: boolean;
  fork?: ReturnType<typeof parseDraft>["findings"][number]["fork"];
  selection?: string; edit?: string;
  questionId?: string;
  affected?: string[];
  revision?: {text:string; question:string};
  reply?: { questionId?:string; affectedFindingIds?:string[]; text: string; question: string; reviewed: boolean };
  key: string; name: string; type: "confirmed" | "unclear" | "missing";
  why: string; question?: string; evidence: readonly { quote: string; start: number; end: number }[];
};
export type Project = { title: string; overview: string; source: string; pieces: Piece[]; demo: boolean };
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
  bookingExample("Online shop", "Create a shop with a product catalogue.", "Let customers reserve items.",
    "Item reservations", "How should a reservation affect available stock?", {
      first:"Send an enquiry", firstImplication:"Staff check stock before confirming the request.",
      second:"Hold stock", secondImplication:"Reduce available inventory and release expired holds.",
    }),
];

export function liveProject(source: string, response: unknown): Project {
  const data = parseDraft([{ id: "request", kind: "request", text: source }], response);
  if (!data.findings.length) throw new Error("No project decisions were found. Add more detail and try again.");
  return {
    title: data.findings.find(f=>f.status==="confirmed" && f.category==="deliverable" &&
      f.statement.length <= 64 && !f.statement.includes("\n"))?.statement.replace(/[.!?]$/, "") || "Client project", overview: source, source, demo: false,
    pieces: data.findings.map(f => ({
      key: "finding-" + f.id, questionId:f.questionId ?? undefined, statement: f.statement, fork: f.fork, conflict: f.conflict, deliverable: f.category === "deliverable",
      preference: (data.questions.find(q => q.id === f.questionId)?.category ?? f.category) === "preference", name: f.topic || f.category, type: f.status,
      evidence: f.evidence, why: f.statement, question: data.questions.find(q => q.id === f.questionId)?.text,
    })),
  };
}

export const unanswered = (p: Piece, answers: Answers) => p.type !== "confirmed" && !answers[p.key];
export function openQuestions(pieces: Piece[], answers: Answers) {
  return pieces.filter(p => unanswered(p, answers)).sort((a,b) => Number(!!a.preference) - Number(!!b.preference));
}

export function candidate(p: Piece) {
  if (p.preference || p.conflict || p.edit) return;
  if (p.reply?.reviewed && (p.deliverable || p.fork)) {
    const {reply} = p;
    if (reply.questionId && reply.questionId !== (p.questionId ?? p.key)) return;
    if (reply.affectedFindingIds && !reply.affectedFindingIds.includes(p.key)) return;
    const text = reply.text.trim();
    if (!checklistWording(text) || /\b(no|not|never|without|remove|omit|exclude|disable|cancel|don’t|don't)\b/i.test(text)) return;
    if (!/^(?:please )?(?:build|create|design|implement|add|include|provide|collect|send|display|show|allow|support|enable|reserve|request|track|integrate|deliver|generate|export|accept|process|hold|confirm)\s+[a-z]/i.test(text)) return;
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

export const questions = (pieces: Piece[]) => pieces.map((p,i) => (i+1) + ". " + p.question).join("\n");

export function compose(project: Project, answers: Answers) {
  const open = openQuestions(project.pieces, answers);
  const confirmed = project.pieces.filter(p => p.type === "confirmed");
  const answered = project.pieces.filter(p => answers[p.key]);
  const scope = confirmed.map(p => {
    const quotes = p.evidence.map(e => "“" + e.quote + "”").join(" ");
    return `• ${p.name}\n  ${quotes}`;
  });
  const replies = answered.map(p => `• ${p.name} — ${answers[p.key]}`);
  const decisions = open.map((p, i) =>
    `${i + 1}. ${p.name}${p.edit ? " (draft: " + p.edit + ")" : ""} — To be confirmed\n   ${p.question}`
  );
  return [
    project.demo ? `${project.title} — Project brief\nDraft for review` : "Project brief\nDraft for review",
    project.demo ? "Project overview" : "Original request",
    project.overview,
    "Confirmed scope",
    scope.join("\n\n") || "No scope confirmed yet.",
    ...(replies.length ? ["Client answers", replies.join("\n")] : []),
    "Open decisions and client questions",
    decisions.join("\n\n") || "All tracked questions have been answered.",
  ].join("\n\n");
}

export function updatePieces(pieces: Piece[], key: string, patch: Partial<Piece>) {
  const reply = patch.reply;
  return pieces.map(p => {
    if (p.key === key) return {...p,...patch};
    if (!("answerDraft" in patch) || !reply || reply.reviewed || !reply.affectedFindingIds?.includes(p.key)) return p;
    return {...p, type:"unclear" as const, reviewed:false, conflict:true,
      question:p.question || "What should change about " + p.name + "?",
      revision:{text:reply.text,question:reply.question},
      reply:p.reply && {...p.reply,reviewed:false}};
  });
}
