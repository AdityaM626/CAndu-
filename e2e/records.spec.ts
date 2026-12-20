import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { ApprovalRecord } from "../lib/records";
const url = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
test.use({ channel: "chrome" });
test("review the invented chat, save, correct, export and isolate workspaces", async ({
  page,
  browser,
}) => {
  const db = new Map<string, ApprovalRecord[]>();
  async function mock(p: Page) {
    await p.route("**/api/records", (route) => {
      const req = route.request(),
        key = req.headers().authorization;
      expect(key?.startsWith("Bearer ")).toBe(true);
      expect(req.url()).toBe(url + "/api/records");
      const rows = db.get(key) ?? [];
      if (req.method() === "GET") return route.fulfill({ json: rows });
      const row = {
        ...req.postDataJSON(),
        recorded_at: "2026-12-20T12:00:00Z",
        id: crypto.randomUUID(),
        content_sha256: "test",
      };
      db.set(key, [row, ...rows]);
      return route.fulfill({ status: 201, json: [row] });
    });
    await p.route("**/api/brief", (r) => r.abort());
  }
  await mock(page);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const link = (name: string) => page.getByRole("link", { name }).click();
  await page.goto(url + "/approval-log");
  await link("Try the invented sample chat");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").selectOption("Tara");
  for (const i of [3, 4]) await dialog.getByRole("checkbox").nth(i).check();
  await click("Use selected messages");
  await expect(page.getByLabel(/Client name/)).toHaveValue("Tara");
  await page.getByLabel(/Asset \/ version/).fill("Café launch");
  await page.getByLabel(/Caption sent/).fill("Fresh coffee today");
  await click("Generate brief");
  await page
    .getByLabel("Edit checklist 1", { exact: true })
    .fill("Use a shorter caption.");
  await expect(
    page.getByRole("button", { name: "Save approval record" }),
  ).toBeDisabled();
  await page.getByLabel(/reviewed the brief/).check();
  await click("Save approval record");
  await link("View in approval log");
  await expect(page.getByText("Fresh coffee today")).toBeVisible();
  await expect(page.getByText(/Use a shorter caption/)).toBeVisible();
  await expect(page.locator("mark")).toHaveCount(3);
  await link("Correct record");
  await expect(page.getByLabel(/Caption sent/)).toHaveValue(
    "Fresh coffee today",
  );
  await page.getByLabel(/Client name/).fill("Tara Rao");
  await page.getByLabel(/reviewed the brief/).check();
  await click("Save approval record");
  await link("View in approval log");
  await link("All records");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.getByText(/Replaced/)).toBeVisible();
  await page.getByPlaceholder("Filter by client").fill("Rao");
  await page.getByRole("combobox").selectOption("approved_with_changes");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const event = page.waitForEvent("download");
  await click("Export CSV");
  const output = await readFile(await (await event).path(), "utf8");
  expect(output).toContain("Tara Rao");
  expect(output.split("\r\n")).toHaveLength(2);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".decisionBadge")).toBeVisible();
  expect(
    await page
      .locator(".logTable")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await link("Café launch");
  await expect(page.getByText(/by Tara Rao/)).toBeVisible();
  const other = await browser.newPage();
  await mock(other);
  await other.goto(page.url());
  await expect(other.getByText(/Record unavailable/)).toBeVisible();
  await other.close();
});
test("unavailable records leave the brief usable", async ({ page }) => {
  await page.route("**/api/records", (r) => r.abort());
  await page.goto(url);
  await page.getByLabel(/reviewed the brief/).check();
  await page.getByRole("button", { name: "Save approval record" }).click();
  await expect(page.getByText(/records are unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy brief" })).toBeEnabled();
});
