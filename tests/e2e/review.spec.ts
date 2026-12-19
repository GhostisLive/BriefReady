import { test, expect } from "@playwright/test";

test("a time-only reply stays in the brief and out of deliverables", async ({page}) => {
  await page.setViewportSize({width:375,height:640});
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.getByText("Find the missing pieces").click();
  await page.getByLabel("Client answer").fill("9am");
  await page.getByText("Review client answer").click();
  await page.getByRole("checkbox").check();
  await page.getByText("Accept reviewed reply").click();
  await page.getByText("Next open").click();
  await expect(page.locator("#inspector")).toBeFocused();
  await expect(page.locator("#inspector")).toHaveAccessibleName("Launch date");
  await page.getByText("Open project brief").click();
  await expect(page.locator("#brief")).toHaveValue(/Appointment booking — 9am/);
  await expect(page.locator(".checklist")).not.toContainText("9am");
});

test("short mobile review returns keyboard focus to the originating decision", async ({page}) => {
  await page.setViewportSize({width:375,height:420});
  await page.goto("/?demo=1");
  const budget = page.locator(".board").getByRole("button",{name:/Budget/});
  await budget.press("Enter");
  const inspector = page.getByRole("complementary",{name:"Budget"});
  await expect(inspector).toBeFocused();
  await expect(inspector.locator("mark")).toHaveCount(0);
  await page.getByRole("button",{name:"Back to decision"}).press("Enter");
  await expect(budget).toBeFocused();
  const deadline = page.locator(".board").getByRole("button",{name:/Deadline/});
  await deadline.press("Space");
  await expect(page.getByRole("complementary",{name:"Deadline"})).toBeFocused();
  await expect(page.locator("#inspector mark")).toHaveText("soon");
});

test("review and brief reflow at a viewport equivalent to 200% zoom", async ({page}) => {
  // Browser zoom halves the available CSS viewport dimensions at 200%.
  await page.setViewportSize({width:640,height:400});
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await page.goto("/");
  await expect(page.getByLabel("Offline example")).toBeVisible();
  expect(await noOverflow()).toBe(true);
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.getByText("Find the missing pieces").click();
  await expect(page.getByRole("radio",{name:/Reserve a slot/})).toBeVisible();
  expect(await noOverflow()).toBe(true);
  await page.getByText("Open project brief").click();
  await expect(page.getByRole("button",{name:/Copy brief/})).toBeVisible();
  expect(await noOverflow()).toBe(true);
});

test("scope impact stays in the selected card and copy uses the original question", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.getByText("Find the missing pieces").click();
  const selected = page.locator(".forkOption:has(input:checked)");
  await expect(page.getByText("Tentative",{exact:true})).toHaveCount(0);
  await page.getByRole("radio",{name:/Reserve a slot/}).check();
  await expect(selected.getByText("Tentative")).toBeVisible();
  await expect(selected.locator("ul")).toBeHidden();
  await selected.getByText("Scope impact").click();
  await expect(selected.locator("ul")).toContainText("overlapping bookings");
  await page.getByText("Copy question",{exact:true}).click();
  await expect(page.getByText("Question copied.")).toBeVisible();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe("What happens after a patient chooses a time?");
  await page.getByRole("radio",{name:/Request a time/}).check();
  await expect(selected).toContainText("delayed confirmations");
  await page.getByLabel("Something else").check();
  await expect(selected.getByText("Tentative")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await page.getByLabel("Client answer").fill("Walk-in queue");
  await page.getByLabel("Not decided").check();
  await expect(page.getByLabel("Client answer")).toHaveValue("Walk-in queue");
  await expect(page.getByText("Scope impact")).toHaveCount(0);
  await page.getByRole("radio",{name:/Request a time/}).check();
  await page.getByLabel("Client answer").fill("Reserve a slot immediately.");
  await page.getByText("Review client answer").click();
  await expect(page.locator(".compareReply")).toContainText("other option");
  await page.getByText("Open project brief").click();
  await expect(page.locator("#brief")).not.toHaveValue(/Walk-in queue|Request a time|Reserve a slot/);
});
test("live Groq returns validated evidence for a synthetic request", async ({request})=>{
  test.skip(process.env.TEST_LIVE_GROQ!=="1","Opt in for a real provider call");
  test.setTimeout(45000);
  const text="Add a contact form. Let customers book appointments.";
  const res=await request.post("/api/analyse",{data:{text},timeout:40000});
  expect(res.status(),await res.text()).toBe(200);
  const data=await res.json();
  expect(data.findings.some((f:{status:string;statement:string})=>f.status==="confirmed" && text.includes(f.statement))).toBe(true);
});

test("invalid requests are rejected before inference", async ({request})=>{
  for (const text of [" ", "x".repeat(10001)]) {
    const res=await request.post("/api/analyse",{data:{text}});
    expect(res.status()).toBe(400);
  }
});


test("demo answers preserve source evidence, update exports and reopen on mobile", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/?demo=1");
  const deadline = page.locator(".board").getByRole("button",{name:/Deadline/});
  await expect(deadline).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("mark")).toHaveText("soon");
  await page.locator(".board").getByRole("button",{name:/Budget/}).click();
  await expect(page.locator("mark")).toHaveCount(0);
  await deadline.click();
  await page.getByLabel("Client answer").fill("March 12");
  await page.getByRole("button",{name:"Review client answer"}).click();
  await page.getByRole("button",{name:"Accept reviewed reply"}).click();
  await expect(deadline).toContainText("Client answer");
  await expect(page.locator("footer")).toContainText("4 OPEN DECISIONS");
  await page.getByRole("button",{name:"Copy open questions"}).click();
  const copied = await page.evaluate(()=>navigator.clipboard.readText());
  expect(copied).toContain("1. What is the budget");
  expect(copied).not.toContain("launch date");
  await page.getByRole("button",{name:"Open project brief"}).click();
  const brief = page.getByLabel("BAKERY WEBSITE");
  await expect(brief).toHaveValue(/Deadline — March 12/);
  await brief.fill("Edited brief");
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByRole("button",{name:"Reopen this decision"}).click();
  await expect(page.locator("footer")).toContainText("5 OPEN DECISIONS");
  await expect(page.locator("mark")).toHaveText("soon");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button",{name:"Brief",exact:true}).click();
  await expect(brief).toHaveValue("Edited brief");
  await page.getByRole("button",{name:"Rebuild from review"}).click();
  await page.locator("dialog.confirmation").getByRole("button",{name:"Cancel"}).click();
  await expect(brief).toHaveValue("Edited brief");
  await page.getByRole("button",{name:"Rebuild from review"}).click();
  await page.locator("dialog.confirmation").getByRole("button",{name:"Rebuild brief"}).click();
  await expect(brief).toHaveValue(/Deadline — To be confirmed/);
});

test("review pairs evidence with a two-column decision board", async ({page}) => {
  await page.setViewportSize({width:1280,height:1024});
  await page.goto("/?demo=1");
  const board = page.locator(".board");
  const inspector = page.locator(".side");
  const boardBox = (await page.locator("#decision-board").boundingBox())!;
  const inspectorBox = (await inspector.boundingBox())!;
  expect(inspectorBox.x - boardBox.x - boardBox.width).toBeCloseTo(18, 1);
  expect(boardBox.width / inspectorBox.width).toBeCloseTo(1, 2);
  await expect(board.locator(".piece").first()).toContainText("new website for our bakery");
  await expect(board.locator(".piece")).toHaveCount(8);
  await expect(board.locator(".selected")).toHaveCSS("background-color","rgb(246, 214, 108)");
  const widths = await board.locator(".piece").evaluateAll(cards => cards.map(card => card.clientWidth));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  await expect(inspector.locator(".quote")).toHaveCSS("font-family",/Inter Variable/);
  await page.setViewportSize({width:520,height:900});
  const mobileBoard = (await board.boundingBox())!;
  expect((await inspector.boundingBox())!.y).toBeGreaterThan(mobileBoard.y + mobileBoard.height);
  const pieces = board.locator(".piece");
  expect((await pieces.nth(0).boundingBox())!.y).toBe((await pieces.nth(1).boundingBox())!.y);
});

test("live intake renders the validated response for its own request", async ({page}) => {
  const source = "Provide a map.";
  const request = source + " This is supporting context.".repeat(16);
  await page.route("**/api/analyse", route => {
    expect(route.request().postDataJSON()).toEqual({text:request});
    return route.fulfill({json:{findings:[{
      id:"map",topic:"Venue map",category:"deliverable",status:"confirmed",statement:source,
      evidence:[{sourceId:"request",quote:source,start:0,end:source.length}],questionId:null,conflict:false,
    }],questions:[]}});
  });
  await page.goto("/");
  await page.getByLabel("01 / CLIENT REQUEST").fill(request);
  await page.getByRole("button",{name:"Find the missing pieces"}).click();
  await expect(page.locator(".piece")).toHaveCount(1);
  await expect(page.locator(".excerpt mark")).toHaveText(source);
  await expect(page.locator(".fullRequest .quote")).toBeHidden();
  await page.getByText("Read full request").click();
  await expect(page.locator(".fullRequest .quote")).toContainText(request);
  await page.getByRole("button",{name:"Jump to quote 1"}).press("Enter");
  await expect(page.locator(".fullRequest mark")).toBeFocused();
  await expect(page.locator(".fullRequest mark")).toBeInViewport();
  await page.getByRole("button",{name:"Return to question"}).press("Enter");
  await expect(page.locator(".fullRequest .quote")).toBeHidden();
  await expect(page.locator("#inspector .question h2")).toBeFocused();
  await expect(page.getByRole("button",{name:"Copy open questions"})).toBeDisabled();
  await page.getByRole("button",{name:"Open project brief"}).click();
  await expect(page.getByRole("textbox",{name:"PROVIDE A MAP",exact:true})).toHaveValue(/Venue map/);
  await expect(page.getByText("Copy checklist")).toBeDisabled();
  await page.getByRole("checkbox").press("Space");
  await expect(page.locator(".listPreview li")).toHaveText("Provide a map.");
});

test("fork choices stay private and contradictory replies need review", async ({page}) => {
  const source = "Include booking.";
  await page.route("**/api/analyse", route => route.fulfill({json:{
    findings:[{id:"booking",topic:"Booking",category:"scope",status:"unclear",statement:source,
      evidence:[{sourceId:"request",quote:source,start:0,end:source.length}],questionId:"q",conflict:false,
      fork:{first:"Request",firstImplication:"Staff review",second:"Instant",secondImplication:"Live calendar"}}],
    questions:[{id:"q",category:"scope",text:"How should booking work?"}]
  }}));
  await page.goto("/");
  await page.getByLabel("01 / CLIENT REQUEST").fill(source);
  await page.getByRole("button",{name:"Find the missing pieces"}).click();
  await expect(page.locator("input:checked")).toHaveCount(0);
  await page.getByLabel("Something else").check();
  await expect(page.getByLabel("Your interpretation")).toHaveCount(0);
  await page.getByText("Edit client questions").click();
  await page.getByLabel(/Blocker/).fill("Which booking steps?");
  await page.getByLabel("Client answer").fill("Remove booking.");
  await page.getByText("Review client answer").click();
  await expect(page.getByText(/Possible conflict/)).toBeVisible();
  await expect(page.getByText("Accept reviewed reply")).toBeDisabled();
  await page.getByText("Open project brief").click();
  const brief = page.getByLabel("CLIENT PROJECT");
  await expect(brief).toHaveValue(/Which booking steps/);
  await expect(brief).not.toHaveValue(/Remove booking|Something else|Live calendar|Staff review/);
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByRole("checkbox").check();
  await page.getByText("Accept reviewed reply").click();
  await page.getByText("Open project brief").click();
  await expect(brief).toHaveValue(/Remove booking/);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByText("Copy checklist")).toBeDisabled();
});

test("editing a confirmed finding preserves evidence and removes checklist eligibility", async ({page}) => {
  await page.goto("/?demo=1");
  await page.locator(".piece").filter({hasText:"Bakery website"}).click();
  await page.getByText("Edit explanation").click();
  await page.getByLabel("Finding wording").fill("New shop");
  await page.getByText("Save as unresolved").click();
  await expect(page.locator("mark")).toHaveText("new website for our bakery");
  await page.evaluate(() => Object.defineProperty(navigator,"clipboard",{value:undefined}));
  await page.getByText("Copy open questions").click();
  await expect(page.getByLabel("Copy manually")).toHaveValue(/What should change/);
  await page.getByText("Open project brief").click();
  await expect(page.getByLabel("BAKERY WEBSITE",{exact:true})).toHaveValue(/New shop.*To be confirmed/);
  await expect(page.getByRole("checkbox")).toHaveCount(2);
});

test("a partial reply reopens only linked decisions", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.getByLabel("Offline example").selectOption("Clinic website");
  await page.getByText("Find the missing pieces").click();
  await page.getByLabel("Client answer").fill("Remove the contact form. Booking is undecided.");
  await page.getByText("Does this reply affect other decisions?").press("Enter");
  await page.getByRole("checkbox",{name:"Clinic website"}).check();
  await page.getByText("Review client answer").click();
  await page.getByRole("checkbox").check();
  await expect(page.getByText("Accept reviewed reply")).toBeDisabled();
  await page.locator(".piece").filter({hasText:"Clinic website"}).first().click();
  await expect(page.getByText("Related client reply")).toBeVisible();
  await expect(page.locator("#inspector")).toContainText("Remove the contact form.");
  await expect(page.locator(".piece").filter({hasText:"Launch date"})).toContainText("Missing");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("selects one feature from a client list without selecting its neighbours",async({page})=>{
  const source="We want a portfolio, pricing page and contact form.";
  const findings=["portfolio","pricing page","contact form"].map((quote,i)=>{
    const start=source.indexOf(quote);
    return {id:"f"+i,topic:quote,category:"deliverable",status:"confirmed",statement:quote,
      evidence:[{sourceId:"request",quote,start,end:start+quote.length}],questionId:null,conflict:false};
  });
  await page.route("**/api/analyse",route=>route.fulfill({json:{findings,questions:[]}}));
  await page.goto("/");
  await page.getByLabel("01 / CLIENT REQUEST").fill(source);
  await page.getByRole("button",{name:/Find the missing/}).click();
  await page.getByText("Open project brief").click();
  await expect(page.locator(".checklist input")).toHaveCount(3);
  await page.getByRole("checkbox",{name:"pricing page"}).check();
  await expect(page.locator(".listPreview li")).toHaveText(["pricing page"]);
});
