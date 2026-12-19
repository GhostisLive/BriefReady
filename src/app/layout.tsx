import "@fontsource-variable/inter";
import type { ReactNode } from "react";

export const metadata = { title: "BriefReady" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
