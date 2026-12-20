import { test, expect } from "@playwright/test";
import { macChat } from "../tests/mac-chat";
import { strToU8, zipSync } from "fflate";

const url = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
test.use({
  channel: "chrome",
  viewport: { width: 375, height: 812 },
  permissions: ["clipboard-read", "clipboard-write"],
});

test("phone upload, selection, private generation, copy and saved attribution", async ({
  page,
}, info) => {
  const requests: unknown[] = [];
  await page.route("**/api/brief", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        verdict: "approved_with_changes",
        approvals: [
          {
            component: "creative",
            source_quote: "The cover artwork is approved.",
            informal: false,
          },
        ],
        edit_tasks: [
          {
            component: "caption",
            source_quote: "Please trim the caption.",
            task: "Trim the caption.",
          },
        ],
        schedule_notes: [],
        clarifying_questions: [],
      },
    });
  });
  await page.goto(url);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Gemini");
  await click("Import from WhatsApp");
  const dialog = page.getByRole("dialog");
  const checkScreen = async (name: string) => {
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(
      true,
    );
    await page.screenshot({ path: info.outputPath(name + ".png") });
  };
  await checkScreen("upload");
  await expect(
    dialog.getByText(/Tested with an export from WhatsApp on Mac/),
  ).toBeVisible();
  await expect(dialog.getByText("Try invented sample chat")).toHaveCount(0);
  await dialog.locator("input[type=file]").setInputFiles({
    name: "invented.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "chat.txt": strToU8(macChat),
        "ignored.jpg": strToU8("private"),
      }),
    ),
  });
  const boxes = dialog.getByRole("checkbox");
  await expect(boxes).toHaveCount(6);
  const client = dialog.getByRole("combobox");
  await client.selectOption("Tara");
  await expect(boxes.first()).toBeDisabled();
  await boxes.nth(1).check();
  await client.selectOption("Kabir");
  await expect(boxes.nth(1)).not.toBeChecked();
  await client.selectOption("Tara");
  await boxes.nth(4).check();
  await boxes.nth(3).check();
  await expect(dialog.locator(".chatItem").nth(4)).toContainText(
    "14/05/26, 2:15:09\u202fPM",
  );
  await checkScreen("selection");
  await click("Use selected messages");
  const feedback =
    "The cover artwork is approved.\n\nPlease trim the caption.\nKeep the café name in the first line.";
  await expect(page.getByPlaceholder(/Paste/)).toHaveValue(feedback);
  expect(requests).toEqual([]);
  await click("Generate brief");
  await expect(page.locator(".decision h2")).toHaveText(
    "Approved with changes",
  );
  expect(requests).toEqual([{ feedback }]);
  await page.getByLabel(/reviewed the brief/).check();
  await click("Copy brief");
  const attribution =
    "WhatsApp export · Tara · 14/05/26, 2:15:09\u202fPM (time as shown in the export)";
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    attribution,
  );
  await click("Save brief");
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  await page.reload();
  await click("Toggle sidebar");
  await click("Tara");
  await expect(page.locator(".importInfo")).toHaveText(attribution);
  await expect(page.locator(".decision h2")).toHaveText(
    "Approved with changes",
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "after lunch",
  );
});
test("sample, limit and paste fallback on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(url);
  await page.getByText("Import from WhatsApp").click();
  await page.getByText("Try invented sample chat").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox")).toHaveCount(6);
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(
    true,
  );
  const upload = async (text: string) =>
    dialog.locator("input[type=file]").setInputFiles({
      name: "sample.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(text),
    });
  await dialog.getByRole("combobox").selectOption("Tara");
  await dialog.getByRole("checkbox").nth(3).check();
  await dialog.getByRole("checkbox").nth(4).check();
  await dialog.getByText("Use selected messages").click();
  await expect(page.locator(".importInfo")).toContainText("14/05/26, 2:15 PM");
  await page.route("**/api/brief", (route) => route.abort());
  await page
    .getByRole("button", { name: "Generate brief", exact: true })
    .click();
  await expect(page.locator(".decision h2")).toHaveText(
    "Approved with changes",
  );
  await page.getByRole("button", { name: "Save brief", exact: true }).click();
  await page.getByRole("button", { name: "Gemini", exact: true }).click();
  await page.getByText("Import from WhatsApp").click();
  await upload(macChat.replace("Thanks!", "x".repeat(5001)));
  await dialog.getByRole("combobox").selectOption("Tara");
  await dialog.getByRole("checkbox").nth(1).check();
  await expect(dialog.getByText("Use selected messages")).toBeDisabled();
  await dialog.getByText("Change file").click();
  await upload(macChat + "\n[bad timestamp] Tara: Extra text");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByText("Paste instead").click();
  await expect(page.getByPlaceholder(/Paste/)).toBeFocused();
});
