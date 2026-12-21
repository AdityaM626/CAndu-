import { generate } from "../lib/gemini";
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
                  headers: [
                    { name: "Subject", value: "Launch" },
                    { name: "From", value: "Tara <tara@example.test>" },
                    { name: "Date", value: "Mon, 14 Dec 2026 12:42:23 +0530" },
                  ],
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
  await page.getByRole("button", { name: "Live AI", exact: true }).click();
  await page.getByRole("button", { name: "Import from Gmail" }).click();
  await page.getByLabel("Read feedback automatically").uncheck();
  for (const name of ["Connect Gmail", "Launch feedback"])
    await page.getByRole("button", { name }).click();
  await page.getByText("Change price to ₹500").click();
  await page.getByRole("button", { name: "Import selected (1)" }).click();
  await expect(page.getByPlaceholder(/Paste/)).toHaveValue(
    "Change price to ₹500",
  );
  await expect(page.getByPlaceholder("Asset name or version")).toHaveValue(
    "Launch",
  );
  await expect(
    page.getByRole("button", { name: "Live AI", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".importInfo")).toHaveText(
    "Gmail · Tara · Mon, 14 Dec 2026 12:42:23 +0530",
  );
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
        verdict: "changes_requested",
        approvals: [],
        schedule_notes: [],
        edit_tasks: [{ component: "creative", task: text, source_quote: text }],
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
  await page.getByRole("button", { name: "Live AI", exact: true }).click();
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

test("only an existing brief thread captures a short approval as a draft", async ({
  page,
}) => {
  test.skip(!process.env.GMAIL_TEST_URL);
  await page.addInitScript(() => {
    localStorage.setItem(
      "revision-brief.history.v1",
      JSON.stringify([
        {
          id: "old",
          live: true,
          asset: "Launch",
          feedback: "Please change logo",
          done: [],
          mail: { thread: "known", id: "before", name: "Riya" },
          brief: { edit_tasks: [], clarifying_questions: [] },
        },
      ]),
    );
  });
  await page.route("https://accounts.google.com/gsi/client", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>o.callback({access_token:'fake',scope:o.scope})})}}}`,
    }),
  );
  const seen: string[] = [];
  await page.route("**/api/brief", (r) => {
    const { feedback } = r.request().postDataJSON();
    seen.push(feedback);
    if (feedback !== "Approved, go ahead") {
      const related = feedback === "Let me check";
      return r.fulfill({
        json: {
          verdict: related ? "unclear" : "none",
          approvals: [],
          schedule_notes: [],
          edit_tasks: [],
          clarifying_questions: related
            ? [
                {
                  question: "Can you confirm after checking?",
                  source_quote: feedback,
                  component: "whole_post",
                  conflict: false,
                },
              ]
            : [],
        },
      });
    }
    return r.fulfill({
      json: {
        verdict: "approved",
        approvals: [
          { component: "whole_post", source_quote: feedback, informal: false },
        ],
        schedule_notes: [],
        edit_tasks: [],
        clarifying_questions: [],
      },
    });
  });
  await page.route("https://gmail.googleapis.com/**", (r) => {
    const url = new URL(r.request().url());
    const id = url.pathname.split("/").pop();
    if (id === "threads")
      return r.fulfill({ json: { threads: [{ id: "new" }, { id: "known" }] } });
    const texts =
      id === "known"
        ? ["Approved, go ahead", "Let me check", "Lunch tomorrow?"]
        : ["👍"];
    const messages = texts.map((text, index) => ({
      id: id + "-" + index,
      internalDate: String(Date.now() - index * 10000),
      labelIds: ["INBOX"],
      payload: {
        mimeType: "text/plain",
        headers: [{ name: "From", value: "Riya <riya@example.org>" }],
        body: { data: Buffer.from(text).toString("base64url") },
      },
    }));
    return r.fulfill({ json: { messages } });
  });
  await page.goto(process.env.GMAIL_TEST_URL!);
  await page.getByRole("button", { name: "Live AI", exact: true }).click();
  await page.getByRole("button", { name: "Import from Gmail" }).click();
  await page.getByRole("button", { name: "Connect Gmail" }).click();
  await expect(page.locator(".decision h2")).toHaveText("Approved");
  await expect.poll(() => seen.length).toBe(3);
  await expect(page.locator("aside .clientName")).toHaveCount(3);
  expect(seen).toEqual([
    "Approved, go ahead",
    "Let me check",
    "Lunch tomorrow?",
  ]);
  const feedback = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("revision-brief.history.v1")!).map(
      (d: { feedback: string }) => d.feedback,
    ),
  );
  expect(feedback).toEqual([
    "Let me check",
    "Approved, go ahead",
    "Please change logo",
  ]);
});

test("automatic HTML email keeps source text and quarantines unmatched evidence", async ({
  page,
}) => {
  test.skip(!process.env.GMAIL_TEST_URL);

  const originalKey = process.env.GEMINI_API_KEY;
  const html =
    "<div>Hi studio,<div>Please update the&nbsp;poster<br>logo hatao!</div><div>Price galat haii.</div></div><script>Approved</script>";
  const text =
    "Hi studio,\nPlease update the\u00a0poster\nlogo hatao!\nPrice galat haii.";
  const requests: string[] = [];
  await page.route("https://accounts.google.com/gsi/client", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: "window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>o.callback({access_token:'fake',scope:o.scope})})}}}",
    }),
  );
  await page.route("https://gmail.googleapis.com/**", (r) =>
    r.fulfill({
      json: r.request().url().includes("/threads/html?")
        ? {
            messages: [
              {
                id: "one",
                labelIds: ["INBOX"],
                payload: {
                  mimeType: "text/html",
                  headers: [
                    { name: "From", value: "Ravi <ravi@example.test>" },
                    { name: "Subject", value: "Poster revisions" },
                    { name: "Message-ID", value: "<one@example.test>" },
                  ],
                  body: { data: Buffer.from(html).toString("base64url") },
                },
              },
            ],
          }
        : { threads: [{ id: "html", historyId: "1" }] },
    }),
  );
  await page.route("**/api/brief", async (r) => {
    const { feedback } = r.request().postDataJSON();
    process.env.GEMINI_API_KEY = "stub";
    try {
      const output = await generate(feedback, async (_, init) => {
        requests.push(
          JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text)
            .feedback,
        );
        const data =
          requests.length === 1
            ? {
                edit_tasks: [
                  {
                    component: "creative",
                    task: "Remove logo",
                    source_quote: "Please update the poster logo hatao!",
                  },
                  {
                    component: "creative",
                    task: "Correct price",
                    source_quote: "Price galat hai.",
                  },
                ],
                approvals: [],
                schedule_notes: [],
                clarifying_questions: [],
              }
            : { quotes: [{ id: 0, source_quote: "Price galat hai." }] };
        return Response.json({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: JSON.stringify(data) }] },
            },
          ],
        });
      });
      await r.fulfill({ json: output });
    } finally {
      if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = originalKey;
    }
  });
  await page.goto(process.env.GMAIL_TEST_URL!);
  for (const name of ["Live AI", "Import from Gmail", "Connect Gmail"])
    await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText("Human review required")).toBeVisible();
  expect(requests).toEqual([text, text, text]);
  await expect(page.getByPlaceholder(/Paste/)).toHaveValue(text);
  await expect(
    page.getByLabel("Edit checklist 1", { exact: true }),
  ).toHaveValue("Remove logo");
  await expect(page.getByText("Edit 2 · the video or design")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save approval record" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Draft client reply" }),
  ).toBeDisabled();
  await page.locator(".tasks .quote").click();
  expect(
    await page
      .getByPlaceholder(/Paste/)
      .evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
  ).toBe("Please update the\u00a0poster\nlogo hatao!");
});
