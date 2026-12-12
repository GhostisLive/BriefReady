import { parseDraft } from "../../lib/domain/brief";
import { fixture, sample } from "./example";

export type Piece = {
  statement?: string; deliverable?: boolean; preference?: boolean; reviewed?: boolean; conflict?: boolean;
  fork?: ReturnType<typeof parseDraft>["findings"][number]["fork"];
  selection?: string; interpretation?: string; edit?: string;
  reply?: { text: string; question: string; reviewed: boolean };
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

export function liveProject(source: string, response: unknown): Project {
  const data = parseDraft([{ id: "request", kind: "request", text: source }], response);
  if (!data.findings.length) throw new Error("No project decisions were found. Add more detail and try again.");
  return {
    title: "Client project", overview: source, source, demo: false,
    pieces: data.findings.map(f => ({
      key: "finding-" + f.id, statement: f.statement, fork: f.fork, conflict: f.conflict, deliverable: f.category === "deliverable",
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
  if (p.reply?.reviewed && (p.deliverable || p.fork)) {
    if (/\b(no|not|never|without|remove|omit|exclude|disable|cancel|don’t|don't)\b/i.test(p.reply.text)) return;
    return p.reply.text;
  }
  if (p.deliverable && p.type === "confirmed" && !p.reply && !p.edit && !p.conflict)
    return p.statement ?? p.evidence.map(e => e.quote).join(" ");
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
    `${project.title} — Project brief\nDraft for review`,
    project.demo ? "Project overview" : "Original request",
    project.overview,
    "Confirmed scope",
    scope.join("\n\n") || "No scope confirmed yet.",
    ...(replies.length ? ["Client answers", replies.join("\n")] : []),
    "Open decisions and client questions",
    decisions.join("\n\n") || "All tracked questions have been answered.",
  ].join("\n\n");
}
