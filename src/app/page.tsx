import Workspace from "../features/review/Workspace";
import "./briefready.css";

export default async function Home({ searchParams }: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const { demo } = await searchParams;
  return <Workspace initialDemo={demo === "1" || demo === "true"} />;
}
