import { expect, test } from "@playwright/test";

test("opens the BriefReady home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "BriefReady" })).toBeVisible();
});
