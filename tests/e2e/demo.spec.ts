import { expect, test } from "@playwright/test";

const source = "Build a clinic website with a contact form. Let patients book appointments.";
const contact = "Build a clinic website with a contact form.";
const booking = "Let patients book appointments.";
function evidence(quote: string) {
  const start = source.indexOf(quote);
  return [{ sourceId: "request", quote, start, end: start + quote.length }];
}

const clinic = {
  findings: [
    {
      id: "contact", topic: "Clinic website and contact form", category: "deliverable",
      status: "confirmed", statement: contact, evidence: evidence(contact), questionId: null, conflict: false,
    },
    {
      id: "booking", topic: "Appointment booking", category: "scope", status: "unclear",
      statement: booking, evidence: evidence(booking),
      questionId: "flow", conflict: false,
      fork: {
        first: "Request a time", firstImplication: "Staff review the request and confirm by phone.",
        second: "Reserve a slot", secondImplication: "Check live availability and confirm immediately.",
      },
    },
    {
      id: "launch", topic: "Launch date", category: "timing", status: "missing",
      statement: "To be confirmed", evidence: [], questionId: "date", conflict: false,
    },
  ],
  questions: [
    { id: "flow", category: "scope", text: "What happens after a patient chooses a time?" },
    { id: "date", category: "timing", text: "When should the site launch, and in which time zone?" },
  ],
};

for (const width of [320, 375, 430, 768, 1024, 1440]) {
  test(`clinic review with keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const capture = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if ((width === 1440 || width === 375) && process.env.CAPTURE_DEMO === "1") {
        await page.screenshot({ path: `tests/e2e/demo/${name}${width===375 ? "-mobile" : ""}.png`, fullPage: true, animations: "disabled" });
      }
    };
    await page.route("**/api/analyse", route => route.fulfill({ json: clinic }));
    await page.goto("/");
    await capture("00-welcome");
    await page.getByLabel("01 / CLIENT REQUEST").fill(source);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /Find the missing/ })).toBeFocused();
    await capture("01-request");
    await page.keyboard.press("Enter");
    const first = page.getByRole("radio", { name: /Request a time/ });
    await expect(first).not.toBeChecked();
    await first.press("Space");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: /Reserve a slot/ })).toBeChecked();
    await capture("02-comparison");
    await page.getByLabel("Client answer").fill("Collect preferred times. Reception will call to confirm.");
    await page.getByRole("button", { name: "Review client answer" }).press("Enter");
    await expect(page.getByRole("alert").filter({hasText: "Possible conflict"})).toBeVisible();
    await capture("03-review");
    await page.getByRole("checkbox").press("Space");
    await page.getByText("Accept reviewed reply").press("Enter");
    await expect(page.getByText("Reviewed client reply")).toBeVisible();
    await capture("04-answer");
    await page.getByText("Add revised reply").click();
    await page.getByLabel("Client answer").fill("Collect preferred times. Reception will email to confirm.");
    const comparison = page.getByRole("group",{name:"Compare replies"});
    await expect(comparison.locator("del")).toHaveText("call");
    await expect(comparison.locator("ins")).toHaveText("email");
    await page.getByText(/Requirement history \(/).click();
    await expect(page.locator(".requirementTimeline li")).toHaveCount(2);
    await page.getByText(/Requirement history \(/).click();
    await page.getByLabel("Client answer").fill("Reserve the selected slot immediately and send a confirmation.");
    await expect(page.getByRole("group",{name:"Compare replies"})).toContainText("Reception will call");
    await capture("04-revision");
    await page.getByText("Cancel revision").click();
    await page.getByText("Open project brief").press("Enter");
    await expect(page.locator("#brief")).toHaveValue(/Reception will call/);
    await expect(page.locator("#brief")).not.toHaveValue(/live availability/);
    await page.getByRole("checkbox", { name: contact }).press("Space");
    await expect(page.locator(".listPreview li")).toHaveText(contact);
    await page.getByRole("button", {name:"Preview"}).click();
    await capture("05-brief");
    if (width === 375) {
      const projects = page.getByRole("button", {name:"My projects"});
      await expect(projects).toHaveCount(0);
      await page.route("**/api/account**", route => route.fulfill({json:{name:"demo",versions:[]}}));
      await page.getByRole("button",{name:"Sign in"}).click();
      await page.getByLabel("Username").fill("demo");
      await page.getByLabel("Password",{exact:true}).fill("demo");
      await page.getByRole("dialog").getByRole("button",{name:"Sign in"}).click();
      await projects.click();
      await page.getByText("Save current version").click();
      await page.getByRole("button",{name:"Brief",exact:true}).click();
      await page.getByText("Edit brief", {exact:true}).click();
      await page.locator("#brief").fill("Changed draft");
      await projects.click();
      await page.getByText("Compare with current").click();
      await expect(page.locator(".comparison mark").last()).toHaveText("+ Changed draft");
      await projects.click();
      await page.getByText("Resume", {exact:true}).click();
      await page.locator("dialog.confirmation").getByRole("button",{name:"Open version"}).click();
      await expect(page.locator("#brief")).toHaveValue(/Reception will call/);
      const download = page.waitForEvent("download");
      await page.getByText("Download for Word", {exact:false}).click();
      expect((await download).suggestedFilename()).toBe("BriefReady.docx");
    }
  });
}

test("two review changes can be undone independently",async({page})=>{
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Freight tracking");
  await page.getByText("Find the missing pieces").click();
  const dismiss=page.getByText("Dismiss this finding");
  await dismiss.click();
  await dismiss.click();
  await expect(page.getByText("Dismissed (2)")).toBeVisible();
  const undo=page.getByText("Undo review edit");
  await undo.click();
  await expect(page.getByText("Dismissed (1)")).toBeVisible();
  await undo.click();
  await expect(page.getByText("Dismissed (1)")).toHaveCount(0);
  await expect(undo).toHaveCount(0);
});

test("reviewer additions stay open until confirmed and can be dismissed and restored", async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Freight tracking");
  await page.getByText("Find the missing pieces").click();
  await page.getByText("Add requirement",{exact:true}).click();
  await page.getByLabel("Work to confirm").fill("Driver reports");
  await page.getByText("Add for client review").click();
  await expect(page.locator("#inspector")).toContainText("Driver reports");
  await page.getByText("Dismiss this finding").click();
  await page.getByText("Open project brief").click();
  await expect(page.locator("#brief")).not.toHaveValue(/Driver reports/);
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByText("Dismissed (1)").click();
  await page.getByText("Restore Driver reports").click();
  await page.getByText("Open project brief").click();
  await page.getByText(/Preview clarification email/).click();
  await expect(page.locator(".clientEmail pre")).toContainText("Driver reports");
  await expect(page.locator(".checklist")).not.toContainText("Driver reports");
  await page.getByText("Assumptions to confirm",{exact:true}).first().click();
  await page.getByLabel("Unverified notes").fill("Dispatch can provide GPS data.");
  await expect(page.locator("#brief")).toHaveValue(/Assumptions to confirm\s+Dispatch/);
  const download = page.waitForEvent("download");
  await page.getByText("Download for Word",{exact:false}).click();
  await (await download).saveAs(test.info().outputPath("sample.docx"));
});

test.describe("first visit on a phone",()=>{
  test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  test("offline starter leads to a decision and export without live analysis",async ({page})=>{
    let requests=0;
    await page.route("**/api/analyse",route=>{requests++;return route.abort()});
    await page.goto("/");
    await page.getByText("Try the clinic example offline").tap();
    await expect(page.getByLabel("Offline example")).toHaveValue("Clinic website");
    await page.getByText("Find the missing pieces").tap();
    await page.getByRole("button",{name:/Review next/}).tap();
    await expect(page.locator("#inspector")).toBeFocused();
    await page.getByLabel("Client answer").fill("Collect preferred times. Reception will call to confirm.");
    await page.getByText("Review client answer").tap();
    await page.getByRole("checkbox",{name:/I checked/}).tap();
    await page.getByText("Accept reviewed reply").tap();
    await page.getByText("Next open").tap();
    await expect(page.locator("#inspector")).toHaveAccessibleName("Launch date");
    await page.getByText("Open project brief").tap();
    await page.getByRole("button",{name:"Preview",exact:true}).tap();
    await expect(page.locator(".draftPreview")).toContainText("Reception will call");
    await expect(page.getByText("Download for Word",{exact:false})).toBeVisible();
    expect(requests).toBe(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
});

if (process.env.CAPTURE_DEMO==="1") test("capture README clinic journey",async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  await page.goto("/");
  await page.getByText("Try the clinic example offline").click();
  const capture = async (name:string)=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)));
    await page.screenshot({path:"screenshots/"+name+".png",animations:"disabled",fullPage:true});
  };
  await expect(page.locator(".intake .feedback")).toHaveCount(0);
  await capture("request");
  await page.getByText("Find the missing pieces").click();
  await expect(page.locator("#inspector")).toHaveAccessibleName("Appointment booking");
  await page.getByRole("radio",{name:/Reserve a slot/}).check();
  await expect(page.locator("#inspector .quote mark.active")).toContainText("book appointments");
  await capture("review");
  await page.getByLabel("Client answer").fill("Collect preferred times. Reception will call to confirm.");
  await page.getByText("Review client answer").click();
  await page.getByRole("checkbox",{name:/I checked/}).check();
  await page.getByText("Accept reviewed reply").click();
  await expect(page.getByText("Reviewed client reply")).toBeVisible();
  await page.getByText("Open project brief").click();
  await page.getByRole("button",{name:"Preview",exact:true}).click();
  await capture("brief");
  await page.locator(".openDecisions summary").click();
  await page.locator(".openDecisions button").filter({hasText:"Launch date"}).click();
  await expect(page.locator("#inspector")).toHaveAccessibleName("Launch date");
});
