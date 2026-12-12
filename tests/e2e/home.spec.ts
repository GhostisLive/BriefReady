import { expect, test } from "@playwright/test";

test("new sessions start on Request and sample output requires the exact sample", async ({page}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", {level:1})).toHaveText(/Every project\s*has missing\s*pieces\./);
  await page.getByRole("button", {name:"Use example"}).click();
  await page.getByLabel("01 / CLIENT REQUEST").fill("A different request");
  await page.getByRole("button", {name:"Find the missing pieces"}).click();
  await expect(page.getByRole("status")).toContainText("Use the sample for this preview.");
  await expect(page.getByRole("button", {name:"Assembly",exact:true})).toBeDisabled();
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
