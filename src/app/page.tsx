import Workspace from "../features/review/Workspace";
import "./briefready.css";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Evaluation, { type Fixture } from "../features/review/Evaluation";
import { cloudEnabled } from "../utils/supabase/server";

const fixtures: Fixture[] = readFileSync(join(process.cwd(),"fixtures/requests/round3.jsonl"),"utf8")
  .trim().split(/\r?\n/).map(line=>JSON.parse(line));

export default async function Home({ searchParams }: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const { demo } = await searchParams;
  return <Workspace cloud={cloudEnabled()} initialDemo={demo === "1" || demo === "true"}><Evaluation fixtures={fixtures}/></Workspace>;
}
