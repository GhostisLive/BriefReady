import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseDraft, exportBrief, sourceSchema } from "../../src/lib/domain/brief";

const rows = readFileSync("fixtures/requests/labels.tsv", "utf8").trimEnd().split("\n").slice(1);
it("covers 30 distinct requests including the booking fixture", () => {
  expect(new Set(rows.map(r => r.split("\t")[0])).size).toBe(30);
  expect(rows[0].split("\t")[0]).toBe(readFileSync("fixtures/requests/booking.txt", "utf8").trim());
});
for (const row of rows) {
  const [text, status, category, quote, checklist, question] = row.split("\t");
  it(text, () => {
    const start = text.indexOf(quote);
    const draft = parseDraft([{ id: "s", kind: "request", text }], {
      findings: [{ id: "f", category, status, statement: quote || category, conflict: false,
        questionId: question ? "q" : null, evidence: quote ? [{ sourceId: "s", quote, start, end: start + quote.length }] : [] }],
      questions: question ? [{ id: "q", category, text: question }] : [],
    });
    const result = exportBrief(draft, new Set(["f"]));
    expect(result.checklist).toBe(checklist ? "- " + checklist : "");
    expect(result.brief).toBe(category + ": " + (status === "confirmed" ? quote : "To be confirmed"));
  });
}

const sources = [{ id: "s", kind: "request", text: "Build a site." }];
const span = { sourceId: "s", quote: "site", start: 8, end: 12 };
const item = { id: "f", status: "confirmed", category: "deliverable", statement: "site", evidence: [span], conflict: false, questionId: null };
it("rejects unsupported spans, conflicts, invented references and duplicate IDs", () => {
  for (const patch of [{ start: 7 }, { end: 99 }, { quote: "app" }, { sourceId: "other" }])
    expect(() => parseDraft(sources, { findings: [{ ...item, evidence: [{ ...span, ...patch }] }], questions: [] })).toThrow();
  for (const findings of [[item, item], [{ ...item, statement: "Build checkout" }], [{ ...item, conflict: true }], [{ ...item, questionId: "unknown" }], [{ ...item, evidence: [] }]])
    expect(() => parseDraft(sources, { findings, questions: [] })).toThrow();
});
it("keeps blockers before preferences and excludes speculative booking branches", () => {
  const questions = ["preference", "timing"].map(category => ({ id: category, text: category, category }));
  const draft = parseDraft(sources, { findings: [item, { ...item, id: "branch", status: "unclear", statement: span.quote, questionId: "timing" }], questions });
  expect(exportBrief(draft, new Set(["f"]))).toMatchObject({ checklist: "- site", questions: "timing\npreference" });
});
it("preserves source whitespace and enforces input limits", () => {
  for (const text of [" ", "x".repeat(10001)]) expect(sourceSchema.safeParse({ ...sources[0], text }).success).toBe(false);
  expect(sourceSchema.parse({ ...sources[0], text: "  site  " }).text).toBe("  site  ");
});

it("limits scope forks to three distinct, evidence-backed decisions with questions", () => {
  const fork = {first:"Request", firstImplication:"Staff confirm.", second:"Reserve", secondImplication:"Website confirms."};
  const finding = {...item, status:"unclear", questionId:"q", fork};
  const questions = [{id:"q", category:"scope", text:"Who confirms?"}];
  const findings = Array.from({length:4}, (_,n)=>({...finding,id:String(n)}));
  expect(parseDraft(sources,{findings:findings.slice(0,3),questions}).findings).toHaveLength(3);
  for (const invalid of [findings,[{...finding,evidence:[],status:"missing"}],[{...finding,questionId:null}],
    [{...finding,fork:{...fork,second:fork.first}}]]) {
    expect(()=>parseDraft(sources,{findings:invalid,questions})).toThrow();
  }
});

it("rejects an unrelated secondary quote even when both offsets exist",()=>{
  const unrelated = {sourceId:"s",quote:"Build",start:0,end:5};
  for(const status of ["confirmed","unclear"]) {
    const finding = {...item,status,evidence:[span,unrelated],questionId:status==="confirmed"?null:"q"};
    expect(()=>parseDraft(sources,{findings:[finding],questions:[{id:"q",category:"scope",text:"Which site?"}]})).toThrow(/each quote/);
  }
});
