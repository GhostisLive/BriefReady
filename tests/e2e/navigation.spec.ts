import { test, expect, type Locator } from "@playwright/test";

test("keyboard-only first visit through the clinic brief",async({page},info)=>{
  await page.goto("/");
  const reach=async(target:Locator)=>{
    for(let i=0;i<40;i++){
      if(await target.evaluate(el=>el===document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    await expect(target).toBeFocused();
  };
  await reach(page.locator(".tryClinic"));
  await page.keyboard.press("Enter");
  await expect(page.locator(".submit")).toBeFocused();
  await page.keyboard.press("Enter");
  const actions=page.getByRole("group",{name:"Recommended next step"});
  await reach(actions.getByRole("button",{name:/Review next/}));
  await page.keyboard.press("Enter");
  await expect(page.locator("#inspector")).toBeFocused();
  await expect(page.locator("#inspector")).toHaveAccessibleName("Appointment booking");
  await reach(page.getByRole("radio").first());
  await page.keyboard.press("Space");
  await expect(page.locator(".forkOption [role=status]")).toContainText("Tentative");
  await reach(actions.getByRole("button",{name:/Open project brief/}));
  await page.keyboard.press("Enter");
  await expect(page.locator("#brief")).toHaveValue(/To be confirmed/);
  await reach(page.getByText("Download for Word"));
  const download=page.waitForEvent("download");
  await page.keyboard.press("Enter");
  await (await download).saveAs(info.outputPath("Clinic.docx"));
});

test("tablet review and reduced keyboard viewport keep actions accessible",async({page})=>{
  await page.goto("/?demo=1");
  for(const width of [768,820,1024,390]){
    await page.setViewportSize({width,height:800});
    await page.locator(".reviewNext .primary").click();
    await expect(page.locator("#inspector")).toBeFocused();
    await expect.poll(()=>page.locator(".reviewNext").evaluate(el=>el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.getByLabel("Client answer").focus();
  await page.setViewportSize({width:390,height:360});
  await expect(page.locator(".side .queue")).toHaveCSS("position","static");
  await expect(page.locator(".reviewNext")).toHaveCSS("position","static");
  await page.keyboard.type("March 12");
  await expect(page.getByLabel("Client answer")).toBeInViewport();
});

// Supply a browser bundle of @guidepup/virtual-screen-reader with globalName "screenReader".
if(process.env.BRIEFREADY_READER) test("virtual screen reader follows the clinic workflow",async({page})=>{
  await page.goto("/");
  await page.addScriptTag({path:process.env.BRIEFREADY_READER!});
  async function read(){
    return page.evaluate<string>(`(async()=>{
      const reader=screenReader.virtual;
      await reader.start({container:document.querySelector('main')});
      try {
        for(let i=0;i<500 && await reader.lastSpokenPhrase()!=="end of document";i++) await reader.next();
        return (await reader.spokenPhraseLog()).join(" ");
      } finally { await reader.stop(); }
    })()`);
  }
  expect(await read()).toMatch(/Try the clinic example offline/i);
  await page.locator(".tryClinic").click();
  await page.locator(".submit").click();
  await page.locator(".reviewNext .primary").click();
  const review=await read();
  for(const name of ["Recommended next step","Appointment booking","Scope Fork","Client answer","What blocks the estimate"])
    expect(review).toContain(name);
  await page.getByText("Open project brief").click();
  expect(await read()).toContain("Download for Word");
});

test("review keeps the question and evidence together with details on demand",async({page},info)=>{
  await page.setViewportSize({width:1280,height:900});
  await page.goto("/?demo=1");
  await expect(page.locator(".readinessBody")).toBeHidden();
  await expect(page.locator(".boardlabel progress")).toHaveCount(1);
  await expect(page.getByLabel("Filter decisions")).toBeVisible();
  await page.screenshot({path:info.outputPath("overview.png")});
  await page.locator(".readinessDetails summary").click();
  await expect(page.locator(".readinessBody")).toContainText("Coverage");
  await page.locator(".readinessDetails summary").click();
  await page.setViewportSize({width:390,height:844});
  await page.locator(".reviewNext .primary").click();
  await expect(page.locator("#inspector")).toBeFocused();
  await expect(page.getByLabel("Client answer")).toBeInViewport();
  const question=page.locator("#inspector .question h2").first();
  await expect(question).toBeInViewport({ratio:1});
  expect((await question.boundingBox())!.y).toBeGreaterThan(await page.locator(".reviewNext").evaluate(el=>el.getBoundingClientRect().bottom));
  await page.screenshot({path:info.outputPath("answer.png")});
});

test.describe("Touch navigation between Brief and Review",()=>{
  test.use({isMobile:true,hasTouch:true,viewport:{width:360,height:740}});
  test("return to a specific question without repeating onboarding", async({page})=>{
    await page.goto("/");
    await page.locator(".tryClinic").tap();
    await page.locator(".submit").tap();
    await page.locator(".reviewTip button").tap();
    await page.getByText("Open project brief").tap();
    await page.locator(".openDecisions summary").tap();
    await page.locator(".openDecisions button").filter({hasText:"Launch date"}).tap();
    const inspector = page.locator("#inspector");
    await expect(inspector).toHaveAccessibleName("Launch date");
    await expect(inspector).toBeFocused();
    await expect(page.locator(".reviewTip")).toHaveCount(0);
    await expect(inspector.locator(".question h2").first()).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
});

test.describe("Phone review filters",()=>{
  test.use({isMobile:true,hasTouch:true});
  test("show the full next action and announce the selected filter",async({page})=>{
    await page.goto("/");
    await page.locator(".tryClinic").tap();
    await page.locator(".submit").tap();
    const filters=page.getByLabel("Filter decisions");
    await expect(filters).toBeVisible();
    for (const width of [320,375,430]) {
      await page.setViewportSize({width,height:800});
      expect(await filters.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      expect(await page.locator(".reviewNext button").evaluateAll(buttons=>
        buttons.every(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight && el.clientHeight>=42)
      )).toBe(true);
      await filters.getByRole("button",{name:/^Scope Fork/}).tap();
      await expect(page.locator(".reviewAnnouncement")).toContainText("1 matching decision. Selected Appointment booking");
      await filters.getByRole("button",{name:/^Missing/}).tap();
      await expect(page.locator(".reviewAnnouncement")).toContainText("Selected Launch date");
      await expect(page.locator("#inspector")).toHaveAccessibleName("Launch date");
      await filters.getByRole("button",{name:/^All/}).tap();
    }
  });
});
