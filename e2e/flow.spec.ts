import { test, expect } from "@playwright/test";
import { example } from "../lib/demo";
const baseURL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
test.use({
  channel: "chrome",
  permissions: ["clipboard-read", "clipboard-write"],
});
for (const width of [390, 1280])
  test("Mock workflow " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(baseURL);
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
      "Live AI",
    );
  });

test("Conflict, progress, source, reviewed reply and local history", async ({
  page,
}) => {
  await page.goto(baseURL);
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

for (const width of [390, 1280]) {
  test("Approval review and evidence " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(baseURL);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    async function choose(name: string) {
      if (width === 390) await button("Toggle sidebar").click();
      await button(name).click();
    }
    await choose("Emoji approval");
    await expect(page.locator(".decision h2")).toHaveText("Approved");
    await expect(page.locator(".decision .informal")).toContainText("👍");
    await expect(page.locator(".review .informal")).toBeVisible();
    await expect(page.locator(".informal")).toHaveCount(2);
    await page.getByLabel(/reviewed the brief/).check();
    await expect(button("Copy brief")).toBeEnabled();
    await button("Draft confirmation").click();
    await expect(page.getByLabel("Client reply draft")).toHaveValue(
      /going live/,
    );
    page.once("dialog", (d) => d.accept());
    await choose("Festival post");
    await button("Toggle theme").click();
    await expect(page.locator(".decision")).toContainText(
      "Still to resolve: the video or design, the caption",
    );
    for (const quote of ["Baaki approved", "Friday ko post mat karna"]) {
      await page.locator(".quote").filter({ hasText: quote }).click();
      expect(
        await page
          .getByPlaceholder(/Paste/)
          .evaluate((t: HTMLTextAreaElement) =>
            t.value.slice(t.selectionStart, t.selectionEnd),
          ),
      ).toBe(quote);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await choose("Explicit approval");
    await expect(page.locator(".informal")).toHaveCount(0);
    await expect(page.getByLabel(/reviewed the brief/)).toBeEnabled();
    await choose("Unrelated");
    await expect(page.getByLabel(/reviewed the brief/)).toBeDisabled();
  });
}

test("legacy checklists remain accessible without invented approval", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "revision-brief.history.v1",
      JSON.stringify([
        {
          asset: "Old campaign",
          id: "old",
          feedback: "Remove logo",
          live: true,
          done: [true],
          brief: {
            edit_tasks: [{ task: "Remove logo", source_quote: "Remove logo" }],
            clarifying_questions: [],
          },
        },
      ]),
    ),
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Live AI", exact: true }).click();
  await page.getByRole("button", { name: "Old campaign", exact: true }).click();
  await expect(page.getByText(/Older brief/)).toBeVisible();
  await expect(page.getByLabel("Complete task 1")).toBeChecked();
  await expect(page.locator(".decision")).toHaveCount(0);
  await expect(page.getByLabel(/reviewed the brief/)).toBeDisabled();
});

test("mode confirmation isolates drafts and supports cancellation", async ({
  page,
}) => {
  await page.goto(baseURL);
  const feedback = page.getByPlaceholder(/Paste/);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await feedback.fill("Please crop the cover");
  await click("Live AI");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await click("Cancel");
  await expect(dialog).toBeHidden();
  await expect(feedback).toHaveValue("Please crop the cover");
  await expect(
    page.getByRole("button", { name: "Examples", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await click("Live AI");
  await click("Switch mode");
  await expect(feedback).toHaveValue("");
  await feedback.fill("Revised text");
  await click("Examples");
  await expect(dialog).toBeVisible();
  await click("Switch mode");
  await expect(feedback).toHaveValue("Approved 👍");
});

test("saved examples and real briefs stay in separate Read and Unread lists", async ({
  page,
}) => {
  await page.goto(baseURL);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const group = (name: string) =>
    page.getByRole("group", { name, exact: true });
  await click("Save brief");
  await expect(group("Read")).toContainText("Explicit approval");
  await click("Live AI");
  await expect(
    page.locator("aside h3").getByText("Examples", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Load example")).toHaveCount(0);
  await expect(group("Read")).toContainText("No read briefs yet");
  await expect(group("Unread")).toContainText("All caught up");
  await click("New brief");
  await expect(
    page.getByRole("button", { name: "Live AI", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByPlaceholder("Asset name or version").fill("Client project");
  await page.getByPlaceholder(/Paste/).fill("Please crop the image");
  await click("Save brief");
  const readToggle = group("Read").getByRole("button", { name: /^Read/ });
  await readToggle.click();
  await expect(group("Read").getByText("Client project")).toHaveCount(0);
  await readToggle.click();
  await click("Mark Client project as unread");
  await expect(group("Unread")).toContainText("Client project");
  await click("Examples");
  await expect(group("Unread")).not.toContainText("Client project");
  await expect(group("Read")).toContainText("Explicit approval");
  await click("Live AI");
  await click("Client project");
  await expect(group("Read")).toContainText("Client project");
});
