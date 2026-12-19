import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";

test("light mode opens by default and dark mode can be selected",async ({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/?demo=1");
  const toggle = page.locator("header").getByRole("button",{name:"Dark mode"});
  await expect(toggle).toHaveText("");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass("dark");
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass("dark");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass("dark");
  await page.screenshot({path:"test-results/dark-review.png",fullPage:true});
  await page.getByRole("button",{name:"Brief",exact:true}).click();
  await expect(page.getByText("Print / Save PDF")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("account settings switch the workspace theme and open saved projects",async ({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.route("**/api/account*",route=>route.fulfill({json:{
    name:"Morgan", email:"morgan@example.com", verified:true, versions:[]
  }}));
  await page.goto("/");
  await page.getByRole("button",{name:"Profile"}).click();
  await page.getByRole("button",{name:"Account settings"}).click();
  const settings=page.getByRole("dialog",{name:"Account settings"});
  await expect(settings).toContainText("Email verified");
  for (const theme of ["Dark","Light"]) {
    const choice=settings.getByRole("button",{name:theme,exact:true});
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed","true");
    await expect(page.locator("header .themeToggle")).toHaveAttribute("aria-pressed",String(theme==="Dark"));
    expect(await settings.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await settings.getByRole("button",{name:"My Projects"}).click();
  await expect(settings).toBeHidden();
  await expect(page.getByRole("region",{name:"My projects"})).toBeVisible();
});

test("signed-in drafts autosave, resume and delete",async ({page,baseURL})=>{
  const name = randomUUID().slice(0,14);
  const password = randomUUID();
  const response = await page.request.post("/api/account",{headers:{origin:baseURL!},data:{
    name,password,email:name+"@example.com",action:"register"
  }});
  expect(response.ok()).toBeTruthy();
  await page.route("**/api/analyse",route=>route.fulfill({status:503,json:{error:"Unavailable"}}));
  await page.goto("/");
  await expect(page.getByRole("button",{name:"My Projects"})).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await page.locator("#request").fill("Build a film directory");
  await expect(page.locator("#request")).toHaveValue("Build a film directory");
  await page.getByText("Find the missing pieces").click();
  await page.getByText("Draft manually").click();
  await page.locator("#brief").fill("Revised scope");
  await expect(page.locator("footer")).toContainText("Version saved");
  await page.reload();
  const projects = page.locator("header").getByRole("button",{name:"My projects"});
  await expect(projects).toHaveText("My Projects");
  await projects.click();
  await page.getByText("Resume",{exact:true}).click();
  await expect(page.locator("#brief")).toHaveValue("Revised scope");
  await expect(page.locator(".syncBar")).toHaveCount(0);
  await page.locator("#brief").fill("Add a membership portal");
  await expect(page.locator(".syncBar")).toHaveText("Version saved");
  await expect(page.locator(".syncBar")).toHaveCount(0);
  await expect(page.locator("footer")).toContainText("Version saved");
  await projects.click();
  const dashboard = page.getByRole("region",{name:"My projects"});
  await dashboard.getByText("Manage project").click();
  await dashboard.getByRole("button",{name:"Rename",exact:true}).click();
  const title = page.getByRole("textbox",{name:"Project name"});
  await title.fill("   ");
  await title.press("Enter");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Enter a project name.");
  await title.fill("Film site");
  await title.press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await projects.click();
  await expect(dashboard.getByText("Film site",{exact:true})).toBeVisible();
  await dashboard.getByText("Resume",{exact:true}).click();
  await expect(page.locator("#brief")).toHaveValue("Add a membership portal");
  await projects.click();
  await dashboard.getByText("Manage project").click();
  await dashboard.getByText("Duplicate").click();
  await dashboard.getByRole("article").filter({hasText:"Film site copy"}).getByText("Manage project").click();
  await dashboard.getByRole("article").filter({hasText:"Film site copy"}).getByText("Archive").click();
  await dashboard.getByRole("button",{name:"Archived",exact:true}).click();
  await expect(dashboard.getByText("Film site copy")).toBeVisible();
  await dashboard.getByRole("button",{name:"History",exact:true}).click();
  await dashboard.getByText("Compare with current").last().click();
  await expect(page.locator(".scopeChanges")).toContainText("Possible extra work");
  await expect(page.locator("footer")).toContainText("Version saved");
  await page.getByRole("button",{name:"Profile"}).click();
  await page.getByRole("button",{name:"Account settings"}).click();
  await page.getByText("Delete account").click();
  await page.getByLabel("Current password").fill(password);
  await page.getByRole("button",{name:"Delete account"}).click();
  await page.locator("dialog.confirmation").getByRole("button",{name:"Delete permanently"}).click();
  await expect(page.getByRole("button",{name:"Sign in"})).toBeVisible();
});

test("resuming old and current requests never writes history until an edit", async ({page,baseURL})=>{
  const name=randomUUID().slice(0,14);
  const registered=await page.request.post("/api/account",{headers:{origin:baseURL!},data:{
    name,password:randomUUID(),email:name+"@example.com",action:"register"
  }});
  expect(registered.ok()).toBeTruthy();
  await page.route("**/api/analyse",route=>route.fulfill({status:503,json:{error:"Unavailable"}}));
  const writes:string[]=[];
  page.on("request",req=>{
    if(req.url().endsWith("/api/account") && req.method()==="POST" && req.postDataJSON().action==="version")
      writes.push(req.postDataJSON().version.manual);
  });
  await page.goto("/");
  const projects=page.locator("header").getByRole("button",{name:"My Projects"});
  await expect(projects).toBeVisible();
  await page.locator("#request").fill("Build a directory");
  await page.getByText("Find the missing pieces").click();
  await page.getByText("Draft manually").click();
  await page.locator("#brief").fill("First draft");
  await expect.poll(()=>writes.length).toBe(1);
  await page.locator("#brief").fill("Newer draft");
  await expect.poll(()=>writes.length).toBe(2);
  await expect(page.locator("footer")).toContainText("Version saved");
  await page.reload();
  for(const [i,text] of ["First draft","First draft","Newer draft","First draft"].entries()){
    await projects.click();
    const library=page.getByRole("region",{name:"My projects"});
    await library.getByRole("button",{name:"History",exact:true}).click();
    const rows=library.getByRole("article");
    await expect(rows).toHaveCount(2);
    await rows.nth(text==="First draft"?1:0).getByText("Resume",{exact:true}).click();
    if(i) await page.locator("dialog.confirmation").getByRole("button",{name:"Open version"}).click();
    await expect(page.locator("#brief")).toHaveValue(text);
    await page.waitForTimeout(1200); // Beyond the 900 ms autosave delay.
    expect(writes).toEqual(["First draft","Newer draft"]);
  }
  await page.locator("#brief").fill("Edited from first draft");
  await expect.poll(()=>writes).toEqual(["First draft","Newer draft","Edited from first draft"]);
  await expect(page.locator("footer")).toContainText("Version saved");
  await projects.click();
  await expect(page.getByText("Save current version")).toBeDisabled();
  await expect(page.locator(".projectSheet")).toHaveCount(3);
  await page.locator(".projectSheet").last().getByText("Duplicate this version").click();
  await expect.poll(()=>writes.at(3)).toBe("First draft");
  await expect(page.locator(".projectSheet")).toHaveCount(2);
  await expect(page.locator(".projectSheet").first()).toContainText("(copy)");
});

test("New Project opens a blank request and protects unsaved work",async ({page})=>{
  await page.route("**/api/account**",route=>route.fulfill({json:{name:"tester",versions:[]}}));
  await page.setViewportSize({width:375,height:812});
  await page.goto("/");
  const projects=page.getByRole("button",{name:"My Projects"});
  const create=page.getByRole("button",{name:"New Project",exact:true});
  await page.getByRole("button",{name:"Dark mode"}).click();
  await projects.click();
  await create.click();
  await expect(page.locator("#request")).toHaveValue("");
  await expect(page.locator("html")).toHaveClass("dark");
  await page.locator("#request").fill("Keep my draft");
  await projects.click();
  await create.click();
  await page.getByRole("button",{name:"Cancel"}).click();
  await expect(create).toBeVisible();
  await create.click();
  await page.getByRole("button",{name:"Discard and start new"}).click();
  await expect(page.locator("#request")).toHaveValue("");
  await expect(projects).toBeVisible();
});
