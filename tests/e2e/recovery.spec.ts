import { expect, test, type Page } from "@playwright/test";

const source = "Build a website for our clinic with a contact form.";
test("local review after an outage preserves the request on mobile",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("**/api/analyse",route=>route.fulfill({status:503,json:{error:"Analysis unavailable"}}));
  await page.goto("/");
  await page.locator("#request").fill(source+" Maybe reminders later. Could we book online? We need it before the fair.");
  await page.locator(".submit").click();
  await page.getByRole("button",{name:"Start local review"}).press("Enter");
  await page.getByRole("button",{name:"Review excerpts"}).click();
  await expect(page.locator("#inspector")).toContainText(source);
  const compact=page.getByRole("button",{name:"Compact view"});
  await compact.press("Enter");
  await expect(compact).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".board button small")).toHaveCount(1);
  await page.getByLabel("Jump to decision").selectOption({index:1});
  await expect(page.locator("#inspector mark.active").first()).toHaveText("Maybe reminders later.");
  await page.getByRole("button",{name:"Brief",exact:true}).click();
  await page.getByText("Preview clarification email").click();
  const download=page.waitForEvent("download");
  await page.getByText("Download client questions (.docx)").click();
  expect((await download).suggestedFilename()).toBe("Client-questions.docx");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
async function dark(page:Page, url="/") {
  await page.setViewportSize({width:390,height:844});
  await page.goto(url);
  await page.getByRole("button",{name:"Dark mode"}).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
}
async function contrast(page:Page,selector:string) {
  await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"});
  const failures = await page.evaluate("axe.run('"+selector+"',{runOnly:['color-contrast']}).then(r=>r.violations.flatMap(v=>v.nodes.map(n=>n.target)))");
  expect(failures).toEqual([]);
}
for(const status of [400,422,429,503,504,"invalid","network"] as const) {
  test("dark analysis recovery "+status,async({page})=>{
    await page.route("**/api/analyse",route=>status==="network" ? route.abort() :
      status==="invalid" ? route.fulfill({body:"invalid"}) :
      route.fulfill({status,json:{error:"Analysis unavailable"},headers:{"Retry-After":"30"}}));
    await dark(page);
    await page.locator("#request").fill(source);
    await page.locator(".submit").click();
    await expect(page.locator(".recovery")).toContainText("Your request is still here");
    await expect(page.locator("#request")).toHaveValue(source);
    await expect(page.locator(".submit")).toContainText("Retry");
    await expect(page.getByText("Draft manually")).toBeVisible();
    await contrast(page,".intake");
  });
}

for(const status of [401,409,503]) {
  test("dark version recovery "+status,async({page})=>{
    const revisions:string[]=[];
    await page.route("**/api/account**",route=>{
      const req=route.request();
      if(req.method()==="POST" && req.postDataJSON().action==="version"){
        revisions.push(req.postDataJSON().version.revision);
        if(revisions.length===1) return route.fulfill({status,json:{error:"Save failed"}});
      }
      return route.fulfill({json:{name:"tester",versions:[]}});
    });
    await page.route("**/api/analyse",route=>route.fulfill({status:503,json:{error:"Unavailable"}}));
    await dark(page);
    await expect(page.getByText("Save request",{exact:true})).toBeVisible();
    await page.locator("#request").fill(source);
    await page.locator(".submit").click();
    await page.getByText("Draft manually").click();
    await page.locator("#brief").fill("My draft");
    const bar=page.locator(".syncBar");
    await expect(bar).toContainText("Save failed");
    await contrast(page,".syncBar");
    if(status===401) {
      await expect(bar).toContainText("Session expired");
      await bar.getByText("Reconnect account").click();
    }
    await bar.getByText(status===409?"Save as new copy":"Retry save").click();
    await expect(bar).toContainText("Version saved");
    await expect(page.locator("#brief")).toHaveValue("My draft");
    expect(revisions).toHaveLength(2);
    expect(revisions[0]===revisions[1]).toBe(status!==409);
  });
}

test("dark empty input and offline draft",async({page,context})=>{
  await dark(page);
  await page.locator(".submit").click();
  await expect(page.locator(".feedback")).toContainText("Paste a request");
  await page.locator("#request").fill(source);
  await context.setOffline(true);
  await expect(page.locator(".submit")).toBeDisabled();
  await expect(page.locator(".syncBar")).toContainText("Offline");
  await contrast(page,".syncBar");
  await page.getByText("Draft manually").click();
  await expect(page.locator("#brief")).toHaveValue(new RegExp(source));
  await context.setOffline(false);
  await expect(page.locator(".syncBar")).toHaveCount(0);
});

test("dark stale export choices and undo rebuild",async({page})=>{
  await dark(page,"/?demo=1");
  const nav=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  await nav("Brief");
  await page.locator("#brief").fill("My edits");
  await nav("Review");
  await page.locator(".board").getByRole("button",{name:/Deadline/}).click();
  await page.getByLabel("Client answer").fill("March 12");
  await nav("Review client answer");
  await nav("Accept reviewed reply");
  await nav("Brief");
  await expect(page.locator(".draftWarning")).toBeVisible();
  await contrast(page,".draftWarning");
  for(const label of ["Copy brief","Copy everything","Print / Save PDF","Download for Word"]) {
    await page.getByText(label).first().click();
    await expect(page.locator(".exportWarning")).toBeVisible();
    await nav("Cancel");
  }
  await nav("Rebuild from review");
  await page.locator("dialog.confirmation").getByRole("button",{name:"Rebuild brief"}).click();
  await expect(page.locator("#brief")).toHaveValue(/March 12/);
  await nav("Restore previous edits");
  await expect(page.locator("#brief")).toHaveValue("My edits");
});

test("dark account load and request save can be retried",async({page})=>{
  let loadFailed=false, saveFailed=false;
  await page.route("**/api/account**",route=>{
    const req=route.request();
    if(!loadFailed || (req.method()==="POST" && !saveFailed)) {
      loadFailed=true;
      if(req.method()==="POST") saveFailed=true;
      return route.fulfill({status:503,json:{error:"Unavailable"}});
    }
    return route.fulfill({json:{name:"tester",versions:[]}});
  });
  await dark(page);
  const bar=page.locator(".syncBar");
  await expect(bar).toContainText("Could not load");
  await bar.getByText("Reconnect account").click();
  await page.locator("#request").fill(source);
  const save=page.getByRole("button",{name:"Save request",exact:true});
  await save.click();
  await expect(bar).toContainText("Save failed");
  await expect(page.locator("#request")).toHaveValue(source);
  await contrast(page,".syncBar");
  await save.click();
  await expect(bar).toHaveCount(0);
  await expect(page.locator(".feedback")).toHaveText("Request saved.");
});

test("dark cancellation prevents duplicate submissions and retains input",async({page})=>{
  let calls=0;
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/analyse",async route=>{
    calls++;
    await pending;
    await route.abort();
  });
  await dark(page);
  await page.locator("#request").fill(source);
  await page.locator(".submit").evaluate(button=>{
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect.poll(()=>calls).toBe(1);
  await expect(page.locator(".submit")).toBeDisabled();
  await page.getByText("Stop analysis").click();
  release();
  await expect(page.locator(".recovery")).toContainText("stopped");
  await expect(page.locator("#request")).toHaveValue(source);
  expect(calls).toBe(1);
});

test("dark guest storage and clipboard failures retain editable work",async({page})=>{
  await page.addInitScript(()=>{
    Storage.prototype.setItem=()=>{throw new Error("Storage full")};
    Object.defineProperty(navigator,"clipboard",{value:undefined});
  });
  await dark(page);
  await page.getByLabel(/Keep draft after refresh/).click();
  await expect(page.getByText(/Tab storage unavailable/)).toBeVisible();
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.locator(".submit").click();
  await page.getByText("Open project brief").click();
  await page.locator("#brief").fill("Keep this text");
  await page.getByText("Copy brief").first().click();
  await expect(page.getByText(/Clipboard unavailable/).first()).toBeVisible();
  await expect(page.locator("#brief")).toHaveValue("Keep this text");
  await page.getByText("Start new project").click();
  await page.locator("dialog.confirmation").getByRole("button",{name:"Cancel"}).click();
  await expect(page.locator("#brief")).toHaveValue("Keep this text");
});

test("dark timeout and malformed findings both allow another attempt",async({page})=>{
  await page.addInitScript(()=>{
    const timeout=AbortSignal.timeout.bind(AbortSignal);
    let first=true;
    AbortSignal.timeout=ms=>{
      if(ms===35000 && first) {
        first=false;
        return AbortSignal.abort(new DOMException("Timed out","TimeoutError"));
      }
      return timeout(ms);
    };
  });
  await page.route("**/api/analyse",route=>route.fulfill({json:{findings:"invalid"}}));
  await dark(page);
  await page.locator("#request").fill(source);
  await page.locator(".submit").click();
  await expect(page.locator(".feedback")).toContainText("timed out");
  await page.locator(".submit").click();
  await expect(page.locator(".recovery")).toContainText("Your request is still here");
  await expect(page.locator("#request")).toHaveValue(source);
  await expect(page.locator(".submit")).toBeEnabled();
});

test("dark Word export failure leaves the brief available for copying",async({page})=>{
  await dark(page,"/?demo=1");
  await page.getByRole("button",{name:"Brief",exact:true}).click();
  await page.locator("#brief").fill("My export");
  await page.evaluate(()=>{URL.createObjectURL=()=>{throw new Error("Download blocked")};});
  await page.getByText("Download for Word").click();
  await expect(page.getByText(/Word export failed/).first()).toBeVisible();
  await expect(page.locator("#brief")).toHaveValue("My export");
  await expect(page.getByText("Copy brief").first()).toBeEnabled();
});

test("unsaved project dialog supports Escape, focus return and dark mode",async({page})=>{
  await dark(page,"/?demo=1");
  const start=page.getByRole("button",{name:"Start new project",exact:true});
  await start.click();
  const dialog=page.getByRole("dialog",{name:"Start a new project?"});
  await expect(dialog).toHaveAccessibleDescription(/unsaved changes/);
  await expect(dialog.getByRole("button",{name:"Cancel"})).toBeFocused();
  await contrast(page,".confirmation");
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(start).toBeFocused();
  await expect(page.locator("#inspector")).toBeVisible();
});
