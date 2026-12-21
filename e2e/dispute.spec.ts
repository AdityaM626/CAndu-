import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const url = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
test.use({ channel: "chrome", viewport: { width: 375, height: 812 } });
for (const dark of [false, true])
  test(
    "phone dispute and first clicks " + (dark ? "dark" : "light"),
    async ({ page }, info) => {
      if (dark)
        await page.addInitScript(() =>
          localStorage.setItem("brief-theme", "dark"),
        );
      let calls = 0;
      await page.route("**/api/brief", (r) => {
        calls++;
        return r.abort();
      });
      let rows: unknown[] = [];
      await page.route("**/api/records", (r) => {
        const req = r.request();
        if (req.method() === "POST")
          rows.push({
            ...req.postDataJSON(),
            id: crypto.randomUUID(),
            recorded_at: new Date().toISOString(),
            content_sha256: "test",
          });
        return r.fulfill({ json: rows });
      });
      const btn = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const screen = async (name: string) => {
        await expect(page.locator(".shell")).toHaveCount(1);
        expect(
          await page
            .locator(".shell")
            .evaluate((e) => e.classList.contains("dark")),
        ).toBe(dark);
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              Array.from(document.querySelectorAll("dialog[open]")).every(
                (d) => d.scrollWidth <= d.clientWidth,
              ),
          ),
          name,
        ).toBe(true);
        await page.screenshot({ path: info.outputPath(name + ".png") });
      };
      await page.goto(url, { waitUntil: "commit" });
      await btn("Live AI").click();
      await expect(btn("Live AI")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText(/Needs a Google account/)).toBeVisible();
      await screen("live");
      await page.reload({ waitUntil: "commit" });
      await btn("Import from Gmail").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await screen("gmail");
      await page.reload({ waitUntil: "commit" });
      await btn("Import from WhatsApp").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await screen("upload");
      await btn("Close").click();
      await btn("Try the dispute example").click();
      await expect(page.getByText(/Lumeya Skincare/)).toBeVisible();
      await btn("Close").click();
      await btn("Examples").click();
      await expect(page.locator(".decision h2")).toHaveText("Approved");
      await screen("examples");
      await btn("Toggle sidebar").click();
      await expect(page.locator(".briefGroup h4 span")).toHaveCount(0);
      await screen("sidebar");
      await btn("Emoji approval").click();
      await expect(page.locator(".informal")).toHaveCount(2);
      await screen("informal");
      await btn("Try the dispute example").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("checkbox").nth(2).check();
      await expect(
        dialog.getByLabel("What was sent for approval?"),
      ).toHaveValue("1");
      const downloaded = page.waitForEvent("download");
      await btn("Download sample image for the file check").click();
      const buffer = await readFile(await (await downloaded).path());
      await screen("chat");
      await btn("Use selected messages").click();
      await btn("Generate brief").click();
      await expect(page.locator(".decision h2")).toHaveText(
        "Approved with changes",
      );
      await expect(
        page.getByLabel("Edit checklist 1", { exact: true }),
      ).toHaveValue("Correct the price on slide 3 from ₹549 to ₹599.");
      await expect(
        page.locator("section").filter({
          has: page.getByRole("heading", { name: "Schedule notes" }),
        }),
      ).toContainText("Publish today.");
      await page.locator(".decision").scrollIntoViewIfNeeded();
      await screen("decision");
      await page.getByLabel(/reviewed the brief/).check();
      await btn("Save approval record").click();
      await page.getByText("View in approval log").click();
      await expect(page.locator(".fileLine")).toBeVisible();
      expect(
        await page
          .locator(".fileLine")
          .evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.clientHeight < 30,
          ),
      ).toBe(true);
      const picker = page.locator("input[type=file]");
      for (const match of [true, false]) {
        const name = match ? "cover.png" : "changed.png";
        await picker.setInputFiles({
          name,
          mimeType: "image/png",
          buffer: match ? buffer : Buffer.from("different"),
        });
        await expect(
          page.getByText(
            match
              ? "This file matches the record"
              : "This is a different file from the one recorded.",
          ),
        ).toBeVisible();
        await expect(page.getByText("Checked file: " + name)).toBeVisible();
        await page.locator(".checkResult").scrollIntoViewIfNeeded();
        await screen(name.slice(0, -4));
      }
      await page.getByText("All records").click();
      await expect(page.locator("tbody")).toContainText("Examples");
      await screen("log");
      expect(calls).toBe(0);
    },
  );
