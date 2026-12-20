import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
test("Gmail imports only selected text before generation", async ({ page }) => {
  test.skip(
    !process.env.GMAIL_TEST_URL,
    "Start a local server with a dummy Google client ID",
  );
  const data = (s: string) => Buffer.from(s).toString("base64url");
  let sent = false;
  await page.route("**/api/brief", (route) => {
    sent = true;
    return route.abort();
  });
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>opts.callback({access_token:'fake',scope:opts.scope})})}}}`,
    }),
  );
  await page.route("https://gmail.googleapis.com/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("/threads/a?")
        ? {
            messages: [
              {
                id: "1",
                payload: {
                  mimeType: "text/plain",
                  body: { data: data("Exclude this") },
                },
              },
              {
                id: "2",
                payload: {
                  headers: [{ name: "Subject", value: "Launch" }],
                  parts: [
                    {
                      mimeType: "text/html",
                      body: {
                        data: data(
                          "<style>bad</style><p>Change price to ₹500</p>",
                        ),
                      },
                    },
                    {
                      mimeType: "text/plain",
                      filename: "secret.txt",
                      body: { data: data("Attachment") },
                    },
                  ],
                },
              },
            ],
          }
        : { threads: [{ id: "a", snippet: "Launch feedback" }] },
    }),
  );
  await page.goto(process.env.GMAIL_TEST_URL!);
  await page.getByRole("button", { name: "Import from Gmail" }).click();
  await page.getByLabel("Read feedback automatically").uncheck();
  for (const name of ["Connect Gmail", "Launch feedback"])
    await page.getByRole("button", { name }).click();
  await page.getByText("Change price to ₹500").click();
  await page.getByRole("button", { name: "Import selected (1)" }).click();
  await expect(page.getByPlaceholder(/Paste/)).toHaveValue(
    "Change price to ₹500",
  );
  await expect(page.getByPlaceholder(/Launch reel/)).toHaveValue("Launch");
  await expect(
    page.getByRole("button", { name: "Gemini", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(sent).toBe(false);
});

test("automatic import skips bulk mail and preserves changes on refresh", async ({
  page,
}) => {
  test.skip(!process.env.GMAIL_TEST_URL);
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>o.callback({access_token:'fake',scope:o.scope})})}}}`,
    }),
  );
  let count = 0;
  let sent = 0,
    generated = 0,
    raw = "";
  await page.route("**/api/brief", (route) => {
    generated++;
    const text = route.request().postDataJSON().feedback;
    return route.fulfill({
      json: {
        edit_tasks: [{ task: text, source_quote: text }],
        clarifying_questions: [],
      },
    });
  });
  await page.route("https://gmail.googleapis.com/**", (route) => {
    if (route.request().url().endsWith("/messages/send")) {
      sent++;
      raw = Buffer.from(
        route.request().postDataJSON().raw,
        "base64url",
      ).toString();
      return route.fulfill({ json: { id: "sent" } });
    }
    const message = (from: string, text: string, id: string) => ({
      id,
      labelIds: ["INBOX"],
      internalDate: String(Date.now()),
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "From", value: from },
          { name: "Subject", value: "Summer sale" },
          { name: "Message-ID", value: "<mail@example.com>" },
        ],
        body: { data: Buffer.from(text).toString("base64url") },
      },
    });
    if (route.request().url().includes("/threads/a?"))
      return route.fulfill({
        json: {
          messages: [
            message("no-reply@example.com", "Please update policy", "spam"),
            message(
              "Rahul <client@example.com>",
              count === 1 ? "Please remove logo" : "Please update price",
              String(count),
            ),
          ],
        },
      });
    count++;
    return route.fulfill({
      json: { threads: [{ id: "a", historyId: String(count) }] },
    });
  });
  await page.goto(process.env.GMAIL_TEST_URL!);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Import from Gmail").click();
  await button("Connect Gmail").click();
  const field = page.getByPlaceholder(/Paste/);
  await expect(field).toHaveValue("Please remove logo");
  const group = (name: string) =>
    page.getByRole("group", { name, exact: true }).locator(".clientName");
  await expect(group("Unread")).toHaveCount(1);
  await field.fill("My draft");
  await button("Mark Rahul as read").click();
  await expect(field).toHaveValue("My draft");
  await button("Mark Rahul as unread").click();
  await button("Check now").click();
  await expect(page.locator("aside .clientName")).toHaveCount(2);
  expect(generated).toBe(2);
  expect(sent).toBe(0);
  await expect(field).toHaveValue("My draft");
  await expect(page.getByText(/Please update policy/)).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await page.locator("aside .clientName").first().click();
  await expect(page.getByLabel("Client reply draft")).toHaveValue(
    /Please update price/,
  );
  await expect(group("Read")).toHaveCount(1);
  await expect(group("Unread")).toHaveCount(1);
  await button("Verify & send reply").click();
  await expect(
    page.getByText("Reply sent to client@example.com"),
  ).toBeVisible();
  expect(sent).toBe(1);
  expect(raw).toContain("To: client@example.com");
  expect(raw).toContain("In-Reply-To: <mail@example.com>");
  await button("Check now").click();
  await expect(page.locator("aside .clientName")).toHaveCount(3);
  await button("Disconnect").click();
  await page.reload();
  await expect(group("Read")).toHaveCount(1);
  await expect(group("Unread")).toHaveCount(2);
  await button("Mark Rahul as unread").click();
  await expect(group("Unread")).toHaveCount(3);
  await expect(button("Import from Gmail")).toBeVisible();
});
