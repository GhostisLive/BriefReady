import { expect, test } from "@playwright/test";

test("20 decisions recalculate priority, linked blockers and revision history",async ({page})=>{
  const source = "Publish a catalog.";
  const questions = Array.from({length:19},(_,i)=>({
    id:"q"+i, text:"Decide item "+i+"?", category:i===18 ? "preference" : "scope"
  }));
  const findings = questions.map(q=>({
    id:q.id, topic:"Item "+q.id.slice(1), questionId:q.id, category:q.category,
    status:"missing", statement:"To be confirmed", evidence:[], conflict:false
  }));
  await page.route("**/api/analyse",route=>route.fulfill({json:{questions,findings:[...findings,{
    id:"catalog",topic:"Catalog",questionId:null,category:"deliverable",status:"confirmed",
    statement:source,evidence:[{sourceId:"request",quote:source,start:0,end:source.length}],conflict:false
  }]}}));
  await page.goto("/");
  await page.getByLabel("01 / CLIENT REQUEST").fill(source);
  await page.getByText("Find the missing pieces").click();
  const count = (n:number)=>expect(page.getByText(n+" estimation blockers",{exact:true})).toBeVisible();
  const first = page.locator(".priorityRow textarea").first();
  await count(18);
  await page.getByText("Edit client questions").click();
  await page.getByLabel("Priority for Item 3",{exact:true}).selectOption("later");
  await count(18);
  await expect(page.locator(".priorityRow textarea").nth(17)).toHaveValue("Decide item 3?");
  await page.getByLabel("Priority for Item 7",{exact:true}).selectOption("first");
  await expect(first).toHaveValue("Decide item 7?");
  await page.locator(".piece").filter({hasText:"Item 7"}).click();
  const answer=page.getByLabel("Client answer",{exact:true});
  await answer.fill("Use a weekly schedule.");
  await page.getByText("Does this reply affect other decisions?").click();
  const linkedItem = page.getByRole("checkbox",{name:"Item 2",exact:true});
  await linkedItem.check();
  await expect(page.getByLabel("Impact preview")).toHaveText("Also review Item 2.");
  await linkedItem.uncheck();
  await expect(page.getByLabel("Impact preview")).toHaveCount(0);
  await page.getByText("Does this reply affect other decisions?").click();
  await page.getByText("Review client answer").click();
  await page.getByText("Accept reviewed reply").click();
  await count(17);
  await expect(first).toHaveValue("Decide item 0?");
  await page.getByText("Reopen this decision").click();
  await count(18);
  await expect(first).toHaveValue("Decide item 7?");
  await page.getByText("Review client answer").click();
  await page.getByText("Accept reviewed reply").click();
  await page.getByText("Open project brief").click();
  await page.getByRole("checkbox").first().check();
  await expect(page.locator(".listPreview li")).toHaveText(source);
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByText("Add revised reply").click();
  await answer.fill("Cancel this change.");
  await page.getByText("Cancel revision").click();
  await count(17);
  await page.getByText("Add revised reply").click();
  await answer.fill("Remove the catalog. Switch to daily.");
  await page.getByText("Does this reply affect other decisions?").click();
  const catalog=page.getByRole("checkbox",{name:"Catalog",exact:true});
  await expect(catalog).toBeChecked();
  await expect(page.getByText(/Possible contradiction with the accepted reply/).first()).toBeVisible();
  await catalog.uncheck();
  await expect(page.getByLabel("Impact preview")).not.toContainText("will leave the checklist");
  await catalog.check();
  await expect(page.getByLabel("Impact preview")).toContainText("from 17 to 19");
  await expect(page.getByLabel("Impact preview")).toContainText("will leave the checklist");
  await count(17);
  await page.getByText("Review client answer").click();
  await count(19);
  await expect(page.getByLabel("Reply history")).toContainText("Use a weekly schedule.");
  const linked=page.getByRole("navigation",{name:"Linked decisions"});
  await linked.getByRole("button",{name:/Catalog/}).press("Enter");
  await expect(page.locator("#inspector")).toHaveAccessibleName("Catalog");
  await linked.getByRole("button",{name:/Item 7/}).press("Enter");
  await expect(page.locator("#inspector")).toHaveAccessibleName("Item 7");
  await expect(page.getByText("Accept reviewed reply")).toBeDisabled();
  await page.getByText("Open project brief").click();
  await expect(page.getByText("Copy checklist")).toBeDisabled();
  await page.getByRole("button",{name:"Review",exact:true}).click();
  await page.getByRole("checkbox",{name:/I checked/}).check();
  await page.getByText("Accept reviewed reply").click();
  await count(18);
  await page.getByText("Edit client questions").click();
  await expect(first).toHaveValue(/Catalog/);
  await page.locator(".piece").filter({has:page.getByText("Catalog",{exact:true})}).click();
  await expect(page.locator("#inspector .scopeNotice")).toContainText("Removed from checklist");
  await expect(page.locator("#inspector .revisionPair:visible")).toContainText("Remove the catalog");
  await answer.fill("Publish a revised catalog.");
  await page.getByText("Review client answer").click();
  await page.getByRole("checkbox",{name:/I checked/}).check();
  await page.getByText("Accept reviewed reply").click();
  await count(17);
  await page.getByText("Open project brief").click();
  await expect(page.getByText("Copy checklist")).toBeDisabled();
  await page.getByRole("checkbox",{name:/Publish a revised catalog/}).check();
  await expect(page.locator(".listPreview li")).toHaveText("Publish a revised catalog.");
});

test("benchmark distinguishes evidence misses, unsupported work and interrupted runs",async ({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/");
  await page.getByRole("button",{name:"Extraction results"}).click();
  const panel=page.getByRole("dialog",{name:"Extraction results"});
  await expect(panel).toContainText("250/250");
  await panel.getByRole("button",{name:"Omitted 10"}).click();
  await expect(panel.locator("article")).toHaveCount(10);
  await expect(panel.locator("article mark").first()).toHaveText("Keep it modern");
  await panel.getByRole("button",{name:"Unsupported 0"}).click();
  await expect(panel).toContainText("No unsupported confirmed deliverables");
  await panel.getByText(/Independent test/).click();
  await expect(panel.getByText(/HTTP 429/)).toBeVisible();
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});
