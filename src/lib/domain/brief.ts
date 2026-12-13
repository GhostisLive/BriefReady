import { z } from "zod";

const text = (limit: number) => z.string().max(limit).refine(s => s.trim().length > 0);
const id = text(80);
export const sourceSchema = z.strictObject({
  id, kind: z.enum(["request", "client_reply"]), text: text(10000),
}).readonly();

const evidence = z.strictObject({
  sourceId: id, quote: text(10000), start: z.int().nonnegative(), end: z.int().positive(),
}).readonly();
const category = z.enum(["deliverable", "constraint", "scope", "timing", "dependency", "acceptance", "preference"]);
const question = z.strictObject({ id, category, text: text(500) }).readonly();
export const scopeFork = z.strictObject({ first: text(120), firstImplication: text(300), second: text(120), secondImplication: text(300) });
export function distinctFork(fork: z.infer<typeof scopeFork>) {
  const normalize = (s:string) => s.trim().toLowerCase().replace(/\s+/g," ").replace(/[.!?]+$/, "");
  return normalize(fork.first) !== normalize(fork.second) &&
    normalize(fork.firstImplication) !== normalize(fork.secondImplication);
}
const finding = z.strictObject({
  fork: scopeFork.optional(), id, topic: text(80).optional(), category, status: z.enum(["confirmed", "unclear", "missing"]), statement: text(1000),
  evidence: z.array(evidence).max(12).readonly(), questionId: id.nullable(), conflict: z.boolean(),
}).readonly();
const draft = z.strictObject({
  findings: z.array(finding).min(1).max(100).readonly(), questions: z.array(question).max(100).readonly(),
}).readonly();
const uniqueIds = (items: readonly { id: string }[]) => new Set(items.map(i => i.id)).size === items.length;

// Sources come from session state, never from the model response.
export function parseDraft(sourceInput: unknown, output: unknown) {
  const sources = z.array(sourceSchema).min(1).max(100).parse(sourceInput);
  return draft.superRefine(({ findings, questions }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (![uniqueIds(sources), uniqueIds(findings), uniqueIds(questions)].every(Boolean))
      fail("Duplicate identifier");
    if (findings.filter(f => f.fork).length > 3) fail("Too many scope forks");
    for (const f of findings) {
      if (f.fork && (f.status !== "unclear" || !f.evidence.length || !f.questionId || !distinctFork(f.fork))) fail("Invalid scope fork");
      if ((f.status === "missing") !== (f.evidence.length === 0)) fail("Invalid evidence count: " + f.id);
      if (f.status === "confirmed" && !f.evidence.some(e => e.quote === f.statement))
        fail("Confirmed wording must match a cited quote: " + f.id);
      if (f.status === "confirmed" && f.conflict) fail("Conflicting confirmation: " + f.id);
      if (f.questionId === null ? f.status !== "confirmed" : !questions.some(q => q.id === f.questionId))
        fail("Missing question: " + f.id);
      for (const e of f.evidence) {
        const source = sources.find(s => s.id === e.sourceId);
        if (!source || e.end > source.text.length || source.text.slice(e.start, e.end) !== e.quote)
          fail("Invalid evidence span: " + f.id);
      }
    }
  }).parse(output);
}

export function exportBrief({ findings, questions }: ReturnType<typeof parseDraft>, reviewed: ReadonlySet<string> = new Set()) {
  return {
    brief: findings.map(f => f.category + ": " + (f.status === "confirmed" ? f.statement : "To be confirmed")).join("\n"),
    checklist: findings.filter(f => reviewed.has(f.id) && f.category === "deliverable" && f.status === "confirmed")
      .map(f => "- " + f.statement).join("\n"),
    questions: [...questions].sort((a, b) => Number(a.category === "preference") - Number(b.category === "preference"))
      .map(q => q.text).join("\n"),
  };
}
