import { test, expect } from "@playwright/test";
import { example } from "../lib/demo";
test.use({
  channel: "chrome",
  permissions: ["clipboard-read", "clipboard-write"],
});
for (const width of [390, 1280])
  test("Mock workflow " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("http://127.0.0.1:3000");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Load example").click();
    await button("Generate brief").click();
    const task = page.getByLabel("Edit checklist 1", { exact: true });
    await task.fill("Remove opening logo animation.");
    await expect(page.getByPlaceholder(/Paste/)).toHaveValue(example);
    await expect(button("Copy brief")).toBeDisabled();
    await page.getByRole("checkbox", { name: /reviewed the brief/ }).check();
    await button("Copy brief").click();
    await expect(button("Copied!")).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("Remove opening logo animation.");
    expect(copied).toContain("₹999");
    expect(copied).toContain("premium");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await button("Remove Edit checklist 1").click();
    await expect(
      page.getByRole("checkbox", { name: /reviewed the brief/ }),
    ).not.toBeChecked();
    await expect(button("Copy brief")).toBeDisabled();
    await page.getByPlaceholder(/Paste/).fill("Custom input");
    await button("Generate brief").click();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Gemini",
    );
  });

test("Conflict, progress, source, reviewed reply and local history", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:3000");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Product teaser");
  await expect(page.getByText("Conflicting instructions")).toBeVisible();
  await page.locator(".questions .quote").click();
  expect(
    await page
      .getByPlaceholder(/Paste/)
      .evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
  ).toBe("Keep the voiceover. Remove the voiceover.");
  await page.getByLabel("Complete task 1").check();
  await expect(page.getByText("1 of 1 complete")).toBeVisible();
  await click("Draft client reply");
  const reply = page.getByLabel("Client reply draft");
  expect(await reply.inputValue()).toContain(
    "Should we keep or remove the voiceover?",
  );
  await page.getByLabel(/reviewed the reply/).check();
  await click("Copy reply");
  await expect(page.getByText("Reply copied!")).toBeVisible();
  await reply.fill("Could you clarify the voiceover?");
  await expect(page.getByRole("button", { name: "Copy reply" })).toBeDisabled();
  await click("Save brief");
  await page.reload();
  await page.locator("aside .row button").first().click();
  await expect(reply).toHaveValue("Could you clarify the voiceover?");
  await expect(page.getByLabel("Complete task 1")).toBeChecked();
  await expect(page.getByLabel(/reviewed the reply/)).not.toBeChecked();
  page.once("dialog", (d) => d.accept());
  await click("Delete Product teaser");
  await expect(
    page.getByText("Save a brief to revisit it here."),
  ).toBeVisible();
});
