import { expect, test } from "@playwright/test";

test("stopping analysis and waiting for a retry preserve the request", async ({page}) => {
  await page.setViewportSize({width:360,height:740});
  await page.goto("/");
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/analyse", route => route.fulfill({
    status:429, headers:{"Retry-After":"3"}, json:{error:"Provider limit reached."}
  }));
  await page.route("**/api/analyse", async route => {
    await pending;
    await route.abort();
  }, {times:1});
  const source = "Create a gallery for a pottery studio.";
  await page.locator("#request").fill(source);
  const started = page.waitForRequest("**/api/analyse");
  await page.getByText("Find the missing pieces").click();
  await started;
  await page.getByRole("button",{name:"Stop analysis"}).click();
  release();
  await expect(page.getByRole("status")).toHaveText("Analysis stopped.");
  const retry = page.getByRole("button",{name:"Retry analysis"});
  await retry.click();
  await expect(page.getByRole("button",{name:/Retry in \d+s/})).toBeDisabled();
  await expect(page.getByText("Draft manually")).toBeEnabled();
  await expect(retry).toBeEnabled({timeout:8000});
  await expect(page.locator("#request")).toHaveValue(source);
});

test("recovery keeps the request through timeout, throttling and malformed output", async ({page}) => {
  await page.route("**/api/analyse", async route => {
    const status = results.shift();
    if (!status) return route.fulfill({body:"invalid response"});
    return route.fulfill({status,json:{error:status === 504 ? "Analysis timed out." : "Retry in a minute."}});
  });
  const results = [504,429];
  await page.goto("/");
  const source = "Build a modern website quickly.";
  await page.locator("#request").fill(source);
  await page.getByText("Find the missing pieces").click();
  for (const message of ["Analysis timed out.", "Retry in a minute."]) {
    await expect(page.getByRole("status")).toHaveText(message);
    await expect(page.locator("#request")).toHaveValue(source);
    await page.getByText("Retry analysis").click();
  }
  await expect(page.getByRole("status")).toContainText("unreadable");
  await page.getByText("Draft manually").click();
  await expect(page.locator("#brief")).toHaveValue(/modern website/);
});

test("review navigation, combined export, print and reset", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Online shop");
  await page.getByText("Find the missing pieces").click();
  await page.getByText("Next open").click();
  await expect(page.getByRole("heading",{name:/When should/})).toBeVisible();
  await page.getByText("Previous open").click();
  await page.getByRole("radio",{name:/Hold stock/}).check();
  await page.getByText("Open project brief").click();
  await page.getByRole("checkbox").check();
  await page.getByText("Copy everything").click();
  await expect(page.getByText("All sections copied",{exact:true})).toBeVisible();
  const text = await page.evaluate(()=>navigator.clipboard.readText());
  expect(text).toContain("- [ ] Create a shop");
  expect(text).toContain("Questions for the client");
  expect(text).not.toContain("Hold stock");
  await page.emulateMedia({media:"print"});
  await expect(page.getByRole("article")).toBeVisible();
  await page.emulateMedia({media:"screen"});
  await page.getByText("Start new project").click();
  await page.locator("dialog.confirmation").getByRole("button",{name:"Discard and start new"}).click();
  await expect(page.locator("#request")).toHaveValue("");
  await expect(page.getByRole("button",{name:"Review",exact:true})).toBeDisabled();
});

test("screen transitions respect motion preferences", async ({page}) => {
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/?demo=1");
  const main = page.getByRole("main");
  await page.getByText("Open project brief").click();
  await expect(main).toHaveCSS("animation-name","screen-in");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await expect(main).toHaveCSS("animation-name","none");
  await page.getByRole("button",{name:"Request",exact:true}).click();
  await expect(main).toHaveCSS("animation-name","none");
  await expect(page.locator(".previewtiles")).toHaveCSS("animation-name","none");
});

test("offline clinic review preserves edits, evidence and preview on a narrow phone", async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.getByRole("button",{name:/Find the missing/}).click();
  await page.getByRole("button",{name:/^Scope Fork/}).click();
  await expect(page.getByRole("radio")).toHaveCount(4);
  await page.getByLabel("Client answer").fill("Please call first.");
  await page.getByText("Edit explanation").click();
  await page.getByLabel("Finding wording").fill("Draft booking");
  await page.getByRole("button",{name:/^Missing/}).click();
  await expect(page.locator("mark")).toHaveCount(0);
  await page.getByRole("button",{name:/^Unclear/}).click();
  await expect(page.locator("mark")).toHaveText("Let patients book appointments.");
  await expect(page.getByLabel("Client answer")).toHaveValue("Please call first.");
  await page.getByText("Edit explanation").click();
  await expect(page.getByLabel("Finding wording")).toHaveValue("Draft booking");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByText("Open project brief").click();
  await page.locator("#brief").fill("To be confirmed\n<em>Edited</em>");
  await page.getByRole("button",{name:"Preview"}).click();
  await expect(page.locator("mark")).toHaveText("To be confirmed");
  await expect(page.getByRole("article")).toContainText("<em>Edited</em>");
  await page.getByText("Edit brief").click();
  await expect(page.locator("#brief")).toHaveValue("To be confirmed\n<em>Edited</em>");
  await page.locator(".openDecisions summary").click();
  await page.locator(".openDecisions button").last().click();
  await expect(page.locator("#inspector")).toBeFocused();
  await expect(page.locator("#inspector")).toBeVisible();
  await page.getByText("Open project brief").click();
  await expect(page.locator("#brief")).toHaveValue("To be confirmed\n<em>Edited</em>");
});

test("empty input, near limit and shop example recovery", async ({page}) => {
  await page.goto("/");
  const input = page.locator("#request");
  await page.getByText("Find the missing pieces").click();
  await expect(input).toBeFocused();
  await input.fill("x".repeat(9999));
  await expect(page.locator("#count")).toContainText("1 character left");
  await page.getByLabel("Offline example").selectOption("Online shop");
  await input.fill("Edited shop");
  await page.getByText("Use live analysis").click();
  await expect(input).toHaveValue("Edited shop");
});

test("new sessions start on Request and sample output requires the exact sample", async ({page}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", {level:1})).toHaveText(/Every project\s*has missing\s*pieces\./);
  await page.getByLabel("Offline example").selectOption("Bakery website");
  await page.getByLabel("01 / CLIENT REQUEST").fill("A different request");
  await page.getByRole("button", {name:"Find the missing pieces"}).click();
  await expect(page.getByRole("status")).toContainText("Use the sample for this preview.");
  await expect(page.getByRole("button", {name:"Review",exact:true})).toBeDisabled();
});

test("original request keeps the selected evidence highlighted in context",async({page})=>{
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Bakery website");
  const source=await page.locator("#request").inputValue();
  await page.getByText("Find the missing pieces").click();
  const inspector=page.locator("#inspector");
  await expect(inspector.getByRole("heading",{name:"Original request"})).toBeVisible();
  for(const [name,quote] of [["Deadline","soon"],["Visual style","modern and premium"]]){
    await page.locator(".board").getByRole("button",{name:new RegExp(name,"i")}).click();
    await expect(inspector.locator(".quote")).toHaveText("“"+source+"”");
    const highlight=inspector.locator(".quote mark.active");
    await expect(highlight).toHaveText(quote);
    await expect(highlight).toHaveCSS("background-color","rgb(246, 214, 108)");
  }
});

test("live failures preserve the request", async ({page}) => {
  await page.route("**/api/analyse", route => route.fulfill({status:502,json:{error:"Analysis failed."}}));
  await page.goto("/");
  await page.getByLabel("01 / CLIENT REQUEST").fill("Build a booking form.");
  await page.getByRole("button", {name:"Find the missing pieces"}).click();
  await expect(page.getByRole("status")).toHaveText("Analysis failed.");
  await expect(page.getByLabel("01 / CLIENT REQUEST")).toHaveValue("Build a booking form.");
  await page.getByText("Draft manually").click();
  await expect(page.locator("#brief")).toHaveValue(/Build a booking form/);
  await page.locator("#brief").fill("My draft");
  await page.getByRole("button",{name:"Request",exact:true}).click();
  await expect(page.getByLabel("01 / CLIENT REQUEST")).toHaveValue("Build a booking form.");
});

test("a guest can draft through a provider cooldown without account writes",async({page})=>{
  const writes:string[]=[];
  page.on("request",r=>{if(r.url().endsWith("/api/account") && r.method()==="POST") writes.push(r.method());});
  await page.route("**/api/analyse",route=>route.fulfill({status:429,headers:{"Retry-After":"45"},json:{error:"Retry later."}}));
  await page.goto("/");
  await expect(page.getByText(/Guest mode/)).toBeVisible();
  await page.getByLabel("01 / CLIENT REQUEST").fill("Allocate lockers.");
  await page.getByRole("button",{name:"Find the missing pieces"}).click();
  await expect(page.getByRole("button",{name:/Retry in/})).toBeDisabled();
  await page.locator("#request").fill("Add a map. Show opening hours.");
  await expect(page.locator(".submit")).toBeEnabled();
  await page.locator(".submit").click();
  await expect(page.getByRole("button",{name:/Retry in/})).toBeDisabled();
  await page.getByText("Draft manually").click();
  await expect(page.locator("#brief")).toHaveValue(/Show opening hours/);
  expect(writes).toEqual([]);
});

test("guest recovery is opt-in, restores edited work and can be cleared",async({page})=>{
  await page.route("**/api/analyse",route=>route.fulfill({status:503,json:{error:"Unavailable"}}));
  await page.goto("/");
  const remember=page.getByLabel("Keep draft after refresh");
  await expect(remember).not.toBeChecked();
  await page.locator("#request").fill("Build a directory.");
  await remember.check();
  await page.getByText("Find the missing pieces").click();
  await page.getByText("Draft manually").click();
  await page.locator("#brief").fill("Edited guest brief");
  await page.reload();
  await page.getByText("Restore guest draft").click();
  await expect(page.locator("#brief")).toHaveValue("Edited guest brief");
  await page.getByRole("button",{name:"Request",exact:true}).click();
  await expect(page.locator("#request")).toHaveValue("Build a directory.");
  await remember.uncheck();
  await page.reload();
  await expect(remember).not.toBeChecked();
  await expect(page.getByText("Restore guest draft")).toHaveCount(0);
  await expect(page.locator("#request")).toHaveValue("");
});
