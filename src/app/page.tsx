import Workspace from "../features/review/Workspace";
import "./briefready.css";
import { cloudEnabled } from "../utils/supabase/server";

export default async function Home({ searchParams }: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const { demo } = await searchParams;
  return <Workspace cloud={cloudEnabled()} initialDemo={demo === "1" || demo === "true"} />;
}
