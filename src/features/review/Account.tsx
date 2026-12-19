import { useRef, useState } from "react";
import { useConfirmation } from "./Confirmation";
import { z } from "zod";

type Profile = {name:string|null;email?:string;verified?:boolean};

export class AccountError extends Error {
  constructor(message:string, readonly status:number) { super(message); }
}

export async function accountAction(data:object) {
  const response = await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),body:JSON.stringify(data)});
  const result = await response.json().catch(()=>null);
  if (!response.ok || !result) throw new AccountError(result?.error || "Account service unavailable. Please retry.", response.status);
  return result;
}

function PasswordField({mode,cloud=false,error}:{cloud?:boolean;mode:"login"|"register"|"reset";error?:string}) {
  const [revealed,setRevealed] = useState(false);
  const minimum = mode==="reset" || (cloud && mode==="register") ? 8 : 4;
  return <div className="secretField">
    <label htmlFor="accountPassword">{mode==="reset" ? "New password" : "Password"}</label>
    <div>
      <input id="accountPassword" name="password" type={revealed ? "text" : "password"} required
        placeholder={mode==="login" ? "Enter your password" : "Choose a password"}
        minLength={minimum} maxLength={128} autoComplete={mode==="login" ? "current-password" : "new-password"}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "passwordError" : mode==="login" ? undefined : "passwordHint"}/>
      <button type="button" aria-label={revealed ? "Hide characters" : "Show characters"} aria-controls="accountPassword"
        onClick={()=>setRevealed(!revealed)}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {revealed && <path d="M3 3L21 21"/>}
        </svg>
      </button>
    </div>
    {error && <small id="passwordError" role="alert">{error}</small>}
    {mode!=="login" && <small id="passwordHint">At least {minimum} characters</small>}
  </div>;
}

export default function Account({name,setName,busy,cloud,unsaved,onExit,dark,changeTheme,openProjects}:{
  dark:boolean;changeTheme:(dark:boolean)=>void;openProjects:()=>void;
  onExit:()=>void;cloud:boolean;unsaved:boolean;
  name:string|null;setName:(name:string|null)=>void;busy:boolean;
}) {
  const { ask, confirmation } = useConfirmation();
  const modal = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const profile = useRef<HTMLButtonElement>(null);
  const [register,setRegister] = useState(false);
  const [authSession,setAuthSession] = useState(0);
  const [panel,setPanel] = useState(name ? "Account settings" : "");
  const [account,setAccount] = useState<Profile>({name:null});
  const [message,setMessage] = useState("");
  const [errors,setErrors] = useState<{email?:string;password?:string}>({});
  const emailLogin = cloud && !register && !name && !panel;
  const [waiting,setWaiting] = useState(false);
  const [codeSent,setCodeSent] = useState(false);
  const [resetEmail,setResetEmail] = useState("");
  const [resetDone,setResetDone] = useState(false);
  const recovering = !name && !!panel;
  function switchForm(next:"login"|"register"|"reset") {
    setErrors({});
    setPanel(next==="reset" ? "Forgot password?" : "");
    setRegister(next==="register");
    setMessage("");
    setResetEmail("");
    setResetDone(false);
    requestAnimationFrame(()=>modal.current?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus());
  }

  async function run(task:()=>Promise<void>) {
    setWaiting(true);
    setMessage("");
    try { await task(); }
    catch (err) { setMessage(err instanceof Error ? err.message : "Try again."); }
    finally { setWaiting(false); }
  }
  async function loadProfile() {
    const response = await fetch("/api/account");
    if (!response.ok) throw new Error("Account settings unavailable.");
    const data:Profile = await response.json();
    if (data.name!==name) {
      throw new Error("Account changed. Refresh the page.");
    }
    return data;
  }
  const content = <>
      <div className="flex">
        <h2 id="accountTitle">{recovering && resetEmail ? "Reset password" : panel || (register ? "Create account" : "Sign in")}</h2>
          <button className="link closeAccount" aria-label="Close" disabled={waiting} onClick={()=>modal.current?.close()}>
            <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14"/></svg>
          </button></div>
      {panel ? <section>
        {panel === "Account settings" ? <>
          <div className="profileIdentity">
            <svg aria-hidden="true" viewBox="0 0 250 118" preserveAspectRatio="xMaxYMax slice">
              {dark ? <g fill="#ffebbc"><path d="M167 16a21 21 0 1 0 22 30 25 25 0 0 1-22-30Z"/>
                <path d="m128 35 2 5 5 2-5 2-2 5-2-5-5-2 5-2zm81-22 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
              </g> : <circle cx="171" cy="45" r="24" fill="#ffd86c"/>}
              <path d="M0 104Q60 40 116 64T250 42V118H0" fill={dark?"#655792":"#84aa87"}/>
              <path d="M0 112Q70 100 143 77T250 87V118H0" fill={dark?"#443d72":"#447866"}/>
              <path d="M0 118Q60 66 146 95T250 65V118Z" fill={dark?"#282645":"#1f5041"}/>
              <path d="M167 118q48-15 9-23t7-13q-27 5 4 11t14 25" fill={dark?"#b7a9f6":"#f9db91"}/>
              {[108,122,222,237].map((x,i)=><path key={x} transform={`translate(${x} ${i<2?92:85}) scale(${i%2?1.2:.8})`} d="M0-29-8-12h4l-7 12h22L4-12h4Z" fill={dark?"#232039":"#183e34"}/>)}
            </svg>
            <span aria-hidden="true">{name?.[0].toUpperCase()}</span>
            <div><strong>{name}</strong><p>{account.email || "No email on file"}</p>
              {account.email && <small>{account.verified ? "✓ Email verified" : "Email not verified"}</small>}
            </div>
          </div>
          {!account.verified && account.email && <button className="link verifyLink" onClick={()=>{setMessage("");setCodeSent(false);setPanel("Verify email");}}>Verify email</button>}
          <fieldset className="themeChoices">
            <legend>Appearance</legend>
            {[false,true].map(night=><button key={String(night)} type="button" aria-pressed={night===dark}
              onClick={()=>changeTheme(night)}>
              <span className={night?"themeSample night":"themeSample"} aria-hidden="true"><i/></span>
              {night?"Dark":"Light"}
            </button>)}
          </fieldset>
          <p className="themeNote">This tab only. New sessions start in light mode.</p>
          <div className="settingsRow">
            <div><b>Saved work</b><p>Requests, briefs and version history</p></div>
            <button className="outline" onClick={()=>{modal.current?.close();openProjects();}}>My Projects</button>
          </div>
          <div className="settingsRow">
            <div><b>Account deletion</b><p>Permanently removes all saved work.</p></div>
            <button className="outline deleteProject" onClick={()=>{setMessage("");setPanel("Delete account");}}>Delete account</button>
          </div>
        </> : <form key={panel} onSubmit={event=>{
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void run(async()=>{
            if (panel==="Delete account") {
              if (!await ask({title:"Delete your account?", message:"This permanently deletes your account, saved requests and every project version. You can’t undo this.", action:"Delete permanently", destructive:true})) return;
              await accountAction({action:"remove",name,password:fields.get("password")});
              onExit();
              return;
            }
            const purpose = name ? "verify" : "reset";
            if (!name && !resetEmail) {
              const email = String(fields.get("email")).trim();
              await accountAction({action:"send",purpose,email});
              setResetEmail(email);
              requestAnimationFrame(()=>modal.current?.querySelector<HTMLInputElement>("input[name=code]")?.focus());
              return;
            }
            await accountAction({action:purpose,...Object.fromEntries(fields)});
            if (name) {
              setAccount(await loadProfile());
              setPanel("Account settings");
              setMessage("Email verified.");
            } else {
              switchForm("login");
              setResetDone(true);
            }
          });
        }}>
          {panel==="Delete account" ? <>
            <p>This permanently removes your requests and project history.</p>
            <label>Current password<input type="password" name="password" required autoComplete="current-password"/></label>
          </> : recovering && !resetEmail ? <>
            <p>Enter your account email to get {cloud ? "password reset instructions" : "a password reset code"}.</p>
            <label>Account email<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254}/></label>
          </> : <>
            {name ? <div className="verificationAddress">
              <p>{codeSent ? "Check your inbox for the code sent to" : "Send a verification code to"}</p>
              <strong>{account.email}</strong>
              <button className="outline" type="button" disabled={waiting} onClick={()=>void run(async()=>{
                await accountAction({action:"send",purpose:"verify"});
                setCodeSent(true);
              })}>{codeSent ? "Resend code" : "Email a code"}</button>
            </div> : <>
              <p>If <strong>{resetEmail}</strong> is registered, {cloud ? "open the reset link in this browser or enter the code from your email below." : "a code is on its way. It expires in 15 minutes."}</p>
              <input name="email" type="hidden" value={resetEmail}/>
            </>}
            <label>Verification code<input name="code" placeholder="Paste your code" required autoCapitalize="none" autoComplete="one-time-code"/></label>
            {name && <p className="codeHint">Codes expire after 15 minutes.</p>}
            {!name && <PasswordField mode="reset"/>}
          </>}
          <button className={panel==="Delete account" ? "primary destructive" : "primary"} disabled={waiting}>{name ? panel : waiting ? "Please wait…" : resetEmail ? "Reset password" : cloud ? "Send reset email" : "Email a code"}</button>
        </form>}
        {recovering ? <div className="authSwitch">
          {resetEmail && <button className="link" disabled={waiting} onClick={()=>switchForm("reset")}>{cloud ? "Resend reset email" : "Request another code"}</button>}
          <button className="link" disabled={waiting} onClick={()=>switchForm("login")}>Back to sign in</button>
        </div> : panel!=="Account settings" && <p><button className="link" disabled={waiting} onClick={()=>{setMessage("");setPanel("Account settings");}}>Back</button></p>}
      </section> : <form key={authSession+"-"+register} noValidate={emailLogin} onInput={event=>{
        if (!emailLogin || !(event.target instanceof HTMLInputElement)) return;
        const field = event.target.name;
        setErrors(current=>({...current,[field]:undefined}));
        setMessage("");
      }} onSubmit={event=>{
        event.preventDefault();
        const form=event.currentTarget;
        const fields=new FormData(form);
        if (emailLogin) {
          const email = String(fields.get("email") ?? "").trim();
          const password = String(fields.get("password") ?? "");
          const issues:typeof errors = {};
          if (!email) issues.email="Enter your email address.";
          else if (!z.email().safeParse(email).success) issues.email="Enter a valid email address, such as name@example.com.";
          if (!password) issues.password="Enter your password.";
          else if (password.length<4) issues.password="Your password is too short. Enter at least 4 characters.";
          setErrors(issues);
          if (issues.email || issues.password) {
            setMessage("");
            form.querySelector<HTMLInputElement>(issues.email ? '[name="email"]' : '[name="password"]')?.focus();
            return;
          }
          fields.set("email",email);
        }
        void run(async()=>{
          const result=await accountAction({action:register?"register":"login",email:register ? fields.get("email") : undefined,name:fields.get(cloud && !register?"email":"username"),password:fields.get("password")});
          form.reset();
          if(result.confirmation) {
            switchForm("login");
            setMessage("Check your inbox to confirm your email, then sign in.");
            return;
          }
          setName(result.name);
          modal.current?.close();
        });
      }}>
        {resetDone && <p role="status">Password changed. Sign in with your new password.</p>}
        {(cloud || register) && <label>Email<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254}
          aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? "emailError" : undefined}/></label>}
        {errors.email && <small id="emailError" role="alert">{errors.email}</small>}
        {(!cloud || register) && <label>Username<input name="username" placeholder={register ? "Choose a username" : "Your username"} autoComplete="username" autoCapitalize="none" required pattern="[A-Za-z0-9_\-]{3,32}" aria-describedby={register ? "usernameHint" : undefined} title="3–32 letters, numbers, underscores or hyphens"/></label>}
        {register && <small id="usernameHint">3–32 letters, numbers, underscores or hyphens</small>}
        <PasswordField cloud={cloud} mode={register ? "register" : "login"} error={errors.password}/>
        {emailLogin && message && <p role="alert">{message}</p>}
        {!register && <button type="button" className="link forgotLink" disabled={waiting} onClick={()=>switchForm("reset")}>Forgot password?</button>}
        <button className="primary" disabled={waiting}>{waiting ? "Please wait…" : register?"Create account":"Sign in"}</button>
        <div className="authSwitch">
          <span>{register ? "Already have an account?" : "New to BriefReady?"}</span>
          <button type="button" className="link" disabled={waiting} onClick={()=>switchForm(register ? "login" : "register")}>{register?"Back to sign in":"Create account"}</button>
        </div>
      </form>}
      {!emailLogin && message && <p role={message==="Email verified." ? "status" : "alert"}>{message}</p>}
  </>;
  return <>
    {name ? <>
      <button ref={profile} className="outline profileButton" aria-label="Profile" title="Profile" popoverTarget="profileMenu" disabled={busy}
        onClick={event=>{
          const bounds = event.currentTarget.getBoundingClientRect();
          if (menu.current) {
            menu.current.style.top = window.scrollY + bounds.bottom + 8 + "px";
            menu.current.style.right = document.documentElement.clientWidth - bounds.right + "px";
          }
        }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/>
        </svg>
      </button>
      <div ref={menu} popover="auto" id="profileMenu" className="profileMenu">
        <strong>{name}</strong>
        <button disabled={waiting} onClick={()=>void run(async()=>{
          setAccount(await loadProfile());
          setPanel("Account settings");
          menu.current?.hidePopover();
          profile.current?.focus();
          modal.current?.showModal();
        })}>Account settings</button>
        <button disabled={waiting} onClick={()=>void run(async()=>{
          if (unsaved && !await ask({title:"Sign out with unsaved changes?", message:"Signing out will discard unsaved work in this tab. Cancel to save your changes first.", action:"Discard and sign out", destructive:true})) return;
          await accountAction({action:"logout"});
          onExit();
        })}>Sign out</button>
        {message && <p role="alert">{message}</p>}
      </div>
    </> : <button className="outline accountButton" disabled={busy || waiting} onClick={()=>{
      switchForm("login");
      modal.current?.showModal();
    }}>Sign in</button>}
    {confirmation}
    <dialog ref={modal} className={name ? "accountPanel settingsPanel" : "accountPanel authPanel"} aria-labelledby="accountTitle" onClose={()=>{
      if (!name) setAuthSession(current=>current+1);
      setMessage("");
    }}>{content}</dialog>
  </>;
}
