import Link from "next/link";
import { redirect } from "next/navigation";
import { cloudEnabled } from "../../../utils/supabase/server";
import ResetForm from "./ResetForm";
import "../../briefready.css";

export default async function Recovery({searchParams}:{searchParams:Promise<{code?:string}>}) {
  if(!cloudEnabled()) redirect("/");
  const {code}=await searchParams;
  return <main className="briefready">
    <section className="accountPanel authPanel" style={{margin:"10vh auto",padding:24,maxWidth:"min(420px,92vw)"}}>
      <h1>Reset password</h1>
      {typeof code==="string" && code ? <ResetForm code={code}/> :
        <p role="alert">This link is incomplete or expired. Request another from Sign in.</p>}
      <Link className="link" href="/" prefetch={false}>Return to BriefReady</Link>
    </section>
  </main>;
}
