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
  return [
    project.title.toUpperCase() + " — PROJECT BRIEF",
    "PROJECT OVERVIEW\n" + project.overview,
    "CONFIRMED SCOPE\n" + (confirmed.map(p => "[ ] " + p.name + " — " + p.evidence.map(e => "“" + e.quote + "”").join(", ")).join("\n") || "None confirmed."),
    "CLIENT ANSWERS\n" + (answered.map(p => p.name + " — " + answers[p.key]).join("\n") || "None recorded."),
    "TO BE CONFIRMED\n" + (open.map(p => p.name + " — To be confirmed").join("\n") || "No unanswered items remain in the tracked checklist."),
    "QUESTIONS FOR THE CLIENT\n" + (questions(open) || "None outstanding in the tracked checklist."),
    "Draft for human review.",
  ].join("\n\n");
}
