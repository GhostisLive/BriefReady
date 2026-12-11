import { test, expect } from "@playwright/test";

test("failure preserves source; a reviewed replacement can enter the checklist", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("**/api/analyse",r=>r.fulfill({status:502,json:{error:"provider failure"}}));
  await page.goto("/");
  const original=page.getByLabel("Original request");
  await original.fill("Let customers book appointments.");
  await page.getByRole("button",{name:"Analyse",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("Analysis failed");
  await page.getByRole("button",{name:"Draft manually"}).click();
  await original.focus(); await original.press("Control+a");
  await page.getByRole("button",{name:"Add selected text"}).click();
  await page.getByLabel("Working interpretation").selectOption("Instant reservation");
  await expect(page.getByRole("button",{name:"Copy checklist (0 reviewed)"})).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Confirm checked items"}).click();
  await expect(page.getByRole("button",{name:"Copy checklist (1 reviewed)"})).toBeEnabled();
  await page.getByLabel("Client reply",{exact:true}).fill("Show available times. Customers will call us.");
  await page.getByRole("button",{name:"Record reply"}).click();
  await expect(page.getByRole("button",{name:"Copy checklist (0 reviewed)"})).toBeDisabled();
  await page.getByRole("button",{name:"Use this reply"}).click();
  await expect(page.locator("mark")).toHaveText("Show available times. Customers will call us.");
  await page.getByText("Evidence history").click();
  await expect(page.locator("details")).toContainText("Let customers book appointments.");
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

test("clinic brief updates one bullet and copies the visible list", async ({page,context})=>{
  const clauses=["Add a form","allow appointment booking","No online payments.","Launch soon."];
  const source=clauses[0]+" and "+clauses[1]+". "+clauses.slice(2).join(" ");
  const topics=["Contact form","Appointments","Payments","Launch date"];
  const findings=clauses.map((quote,n)=>({
    id:"f"+n, topic:topics[n], category:["deliverable","scope","constraint","timing"][n],
    status:n===3 || n===1?"unclear":"confirmed", statement:quote, conflict:false, questionId:n===3?"q":n===1?"booking":null,
    ...(n===1?{fork:{first:"Appointment request",firstImplication:"Staff approve requests.",second:"Instant reservation",secondImplication:"The site confirms a slot."}}:{}),
    evidence:[{sourceId:"request",quote,start:source.indexOf(quote),end:source.indexOf(quote)+quote.length}],
  }));
  await page.route("**/api/analyse",r=>r.fulfill({json:{findings,questions:[{id:"booking",category:"scope",text:"How should booking work?"},{id:"q",category:"timing",text:"What date are you aiming for?"}]}}));
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Original request").fill(source);
  await page.getByRole("button",{name:"Analyse",exact:true}).click();
  const list=page.getByRole("list",{name:"Revised brief"}).getByRole("listitem");
  await expect(list).toHaveCount(4);
  for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
  await page.getByRole("button",{name:"Confirm checked items"}).click();
  const interpretation=page.getByLabel("Working interpretation");
  await expect(interpretation).toHaveValue("");
  const beforeChoices=await list.allTextContents();
  await expect(interpretation).toHaveAccessibleDescription(/reviewed client wording/);
  for (const choice of ["Appointment request","Instant reservation","Something else","Not decided"]) {
    await interpretation.selectOption(choice);
    await page.getByRole("button",{name:"Copy brief",exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(beforeChoices.map(s=>"- "+s).join("\n"));
    await page.getByRole("button",{name:"Copy checklist (1 reviewed)"}).click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe("- Add a form");
  }
  const before=await list.allTextContents();
  const booking=page.locator("section").nth(1);
  const reply="Show available times. Patients will call reception to book.";
  await booking.getByLabel("Client reply").fill(reply);
  await booking.getByRole("button",{name:"Record reply"}).click();
  await expect(list.nth(1)).toContainText("Needs review");
  await booking.getByRole("button",{name:"Use this reply"}).click();
  await booking.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Confirm checked items"}).click();
  const expected=[before[0],"Appointments — Revised and reviewed: "+reply,before[2],before[3]];
  await expect(list).toHaveText(expected);
  await expect(list.nth(3)).toContainText("To be confirmed: Launch soon. Ask: What date are you aiming for?");
  await page.getByRole("button",{name:"Copy brief",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(expected.map(s=>"- "+s).join("\n"));
  await expect(page.getByRole("button",{name:"Copy checklist (2 reviewed)"})).toBeEnabled();
});

test("live clinic booking fork leads to a reviewed client correction", async ({page,context})=>{
  test.skip(process.env.TEST_LIVE_GROQ!=="1","Uses a real Groq request");
  test.setTimeout(50000);
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Original request").fill("Build a clinic website with a contact form. Let patients book appointments. No online payments. We have not decided on a launch date.");
  const response=page.waitForResponse(r=>r.url().endsWith("/api/analyse"));
  await page.getByRole("button",{name:"Analyse",exact:true}).click();
  const result=await response;
  expect(result.status(),await result.text()).toBe(200);
  const booking=page.locator("section").filter({has:page.getByRole("group")}).filter({has:page.locator("mark").filter({hasText:/book|appointment/i})}).first();
  await expect(booking.getByLabel("Working interpretation")).toHaveValue("",{timeout:35000});
  const reply="Show available times. Patients will call reception to book.";
  await booking.getByLabel("Client reply").fill(reply);
  await booking.getByRole("button",{name:"Record reply"}).click();
  await booking.getByRole("button",{name:"Use this reply"}).click();
  await booking.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Confirm checked items"}).click();
  await page.getByRole("button",{name:"Copy checklist (1 reviewed)"}).click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe("- "+reply);
});

test("compares each reply before a revised deliverable can be confirmed", async ({page}) => {
  await page.goto("/");
  const original = page.getByLabel("Original request");
  await original.fill("Add a calendar.");
  await page.getByRole("button",{name:"Draft manually"}).click();
  await original.focus();
  await original.press("Control+a");
  await page.getByRole("button",{name:"Add selected text"}).click();
  await page.getByLabel("Client question").fill("Should it show available times?");
  for (const reply of ["Show available times.", "Hide available times."]) {
    await page.getByLabel("Client reply",{exact:true}).fill(reply);
    await page.getByRole("button",{name:"Record reply"}).click();
  }
  await page.getByRole("button",{name:"Use this reply"}).first().click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Use this reply"})).toHaveCount(1);
  await page.getByRole("button",{name:"Keep current wording"}).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Confirm checked"}).click();
  await page.getByText("Evidence history").click();
  await expect(page.locator("details")).toContainText("Should it show available times?");
  await expect(page.locator("details")).toContainText("Hide available times.");
});

test("keeps conflicting source visible and an undecided reply out of the checklist", async ({page})=>{
  const source="Add checkout. Exclude checkout.";
  const clauses=["Add checkout.","Exclude checkout."];
  const findings=[{id:"conflict",category:"scope",status:"unclear",statement:"To be confirmed",conflict:true,questionId:"q",
    evidence:clauses.map(quote=>({sourceId:"request",quote,start:source.indexOf(quote),end:source.indexOf(quote)+quote.length}))}];
  await page.route("**/api/analyse",r=>r.fulfill({json:{findings,questions:[{id:"q",category:"scope",text:"Should checkout be included?"}]}}));
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.getByLabel("Original request").fill(source);
  await page.getByRole("button",{name:"Analyse",exact:true}).press("Enter");
  await expect(page.locator("mark")).toHaveText(clauses);
  await page.getByLabel("Client reply",{exact:true}).fill("We have not decided yet.");
  await page.getByRole("button",{name:"Record reply"}).press("Enter");
  await page.getByRole("button",{name:"Keep decision open"}).press("Enter");
  await expect(page.getByRole("list",{name:"Revised brief"})).toContainText("Should checkout be included?");
  await expect(page.getByRole("button",{name:"Copy checklist (0 reviewed)"})).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
