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
      if (!f.conflict && f.evidence.some(e => e.quote !== f.statement))
        fail("Finding wording must match each quote: " + f.id);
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

export function deferredScope(value:string) {
  const text=value.replace(/\bbuy now[ ,]+pay later\b/gi,"");
  if(/\b(?:phase (?:two|2)|later|eventually|after launch|future phase|post-launch|down the road)\b/i.test(text)) return "Future phase";
  if(/\b(?:maybe|might|optional|nice[- ]to[- ]have|if time allows|would be nice|not essential)\b/i.test(text)) return "Optional";
}

export function checklistWording(value: string) {
  const wording = value.trim();
  if(deferredScope(wording)) return false;
  return !!wording && !/^(?:please )?(?:skip|leave out|don[\u2019\x27]t|must not|remove)\b|\b(?:out of scope|not (?:included|required|needed|allowed)|prohibited|forbidden|excluded)\b/i.test(wording) && !/^(?:without|no|never|exclude|avoid|omit|do not)\b|\bwithout (?:tracking|analytics)\b/i.test(wording) && !/^(?:(?:at|by|around|before|after)\s+)?(?:\d{1,2}(?::\d\d)?\s*(?:am|pm)|\d{1,2}:\d\d|\d[\d,.]*\s*(?:usd|inr|eur|days?|weeks?|months?)?|today|tomorrow|next (?:week|month)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)[.!]?$/i.test(wording)
    && !/(?:[$₹£€]\s*\d|\b(?:budget|deadline|prefer(?:ably|ences?)?|tbd|maybe|might|possibly|undecided|unsure|if possible)\b)/i.test(wording)
    && !/^(?:launch|deliver|ship|finish|due) (?:at|on|in|by|before)\b/i.test(wording)
    && !/^(?:(?:we|i) (?:want|like) (?:it )?)?(?:modern|premium|simple|easy|asap|soon|blue|red|green)(?: and (?:modern|premium|simple|easy))?[.!]?$/i.test(wording)
    && !/^(?:by |on )?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b/i.test(wording);
}

export function exportBrief({ findings, questions }: ReturnType<typeof parseDraft>, reviewed: ReadonlySet<string> = new Set()) {
  return {
    brief: findings.map(f => f.category + ": " + (f.status === "confirmed" ? f.statement : "To be confirmed")).join("\n"),
    checklist: findings.filter(f => reviewed.has(f.id) && f.category === "deliverable" && f.status === "confirmed" && checklistWording(f.statement))
      .map(f => "- " + f.statement).join("\n"),
    questions: [...questions].sort((a, b) => Number(a.category === "preference") - Number(b.category === "preference"))
      .map(q => q.text).join("\n"),
  };
}
