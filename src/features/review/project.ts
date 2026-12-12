import { parseDraft } from "../../lib/domain/brief";
import { fixture, sample } from "./example";

export type Piece = {
  key: string; name: string; type: "confirmed" | "unclear" | "missing";
  why: string; question?: string; evidence: readonly { quote: string; start: number; end: number }[];
};
export type Project = { title: string; overview: string; source: string; pieces: Piece[]; demo: boolean };
export type Answers = Record<string, string>;

export const example: Project = {
  title: "Bakery website", overview: "Develop a new website for the client's bakery.", source: sample, demo: true,
  pieces: fixture.map(p => ({
    ...p, evidence: "quote" in p ? [{ quote: p.quote, start: sample.indexOf(p.quote), end: sample.indexOf(p.quote) + p.quote.length }] : [],
  })),
};

export function liveProject(source: string, response: unknown): Project {
  const data = parseDraft([{ id: "request", kind: "request", text: source }], response);
  if (!data.findings.length) throw new Error("No project decisions were found. Add more detail and try again.");
  return {
    title: "Client project", overview: source, source, demo: false,
    pieces: data.findings.map(f => ({
      key: f.id, name: f.topic || f.category, type: f.status,
      evidence: f.evidence, why: f.statement, question: data.questions.find(q => q.id === f.questionId)?.text,
    })),
  };
}

export const unanswered = (p: Piece, answers: Answers) => p.type !== "confirmed" && !answers[p.key];
export const questions = (pieces: Piece[]) => pieces.map((p,i) => (i+1) + ". " + p.question).join("\n");

export function compose(project: Project, answers: Answers) {
  const open = project.pieces.filter(p => unanswered(p, answers));
  const confirmed = project.pieces.filter(p => p.type === "confirmed");
  const answered = project.pieces.filter(p => answers[p.key]);
  const scope = confirmed.map(p => {
    const quotes = p.evidence.map(e => "“" + e.quote + "”").join(" ");
    return `• ${p.name}\n  ${quotes}`;
  });
  const replies = answered.map(p => `• ${p.name} — ${answers[p.key]}`);
  const decisions = open.map((p, i) =>
    `${i + 1}. ${p.name} — To be confirmed\n   ${p.question}`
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
