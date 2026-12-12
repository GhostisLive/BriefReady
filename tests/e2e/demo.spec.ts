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
      statement: "The request leaves confirmation open.", evidence: evidence(booking),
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

for (const width of [375, 768, 1440]) {
  test(`clinic review with keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const capture = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 1440 && process.env.CAPTURE_DEMO === "1") {
        await page.screenshot({ path: `tests/e2e/demo/${name}.png`, fullPage: true, animations: "disabled" });
      }
    };
    await page.route("**/api/analyse", route => route.fulfill({ json: clinic }));
    await page.goto("/");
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
    await page.getByText("Open project brief").press("Enter");
    await expect(page.locator("#brief")).toHaveValue(/Reception will call/);
    await expect(page.locator("#brief")).not.toHaveValue(/live availability/);
    await page.getByRole("checkbox", { name: contact }).press("Space");
    await expect(page.locator(".listPreview li")).toHaveText(contact);
    await page.getByRole("button", {name:"Preview"}).click();
    await capture("05-brief");
  });
}
