import { feedbackMessage } from "../lib/gmail";
import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "../lib/gemini";
import { summary, consistent } from "../lib/verdict";
import { retrySeconds } from "../lib/rate-limit";
import { samples, replyFor, demo, example } from "../lib/demo";
import { POST } from "../app/api/brief/route";
import { cases, assess } from "./cases";
process.env.GEMINI_API_KEY = "stub";
const reply = (value: unknown) =>
  Response.json({
    candidates: [
      {
        finishReason: "STOP",
        content: { parts: [{ text: JSON.stringify(value) }] },
      },
    ],
  });
const fixtures: [string[], string[]][] = [
  [["Crop to 4:5", "Remove captions"], []],
  [[], ["What would feel punchier to you?"]],
  [[], []],
  [[], ["Should we keep or remove the logo?"]],
  [["Show ₹1,299 at 00:07", "Add Mira on 12 May"], []],
  [["Don’t change the music"], []],
  [[], []],
  [["Remove subtitles"], []],
];
cases.slice(0, fixtures.length).forEach((c, i) =>
  test(c.name, async () => {
    const { feedback } = c;
    const [tasks, questions] = fixtures[i];
    const result = await generate(feedback, async (_, init) => {
      const payload = JSON.parse(String(init?.body));
      assert.equal(
        JSON.parse(payload.contents[0].parts[0].text).feedback,
        feedback,
      );
      assert.equal(
        payload.generationConfig.responseMimeType,
        "application/json",
      );
      return reply(
        i === 2
          ? demo
          : {
              verdict: c.verdict,
              approvals: [],
              schedule_notes: [],
              edit_tasks: tasks.map((task) => ({
                component: "creative",
                task,
                source_quote: task,
              })),
              clarifying_questions: questions.map((question) => ({
                component: "creative",
                question,
                conflict: i === 3,
                source_quote: feedback,
              })),
            },
      );
    });
    assess(c, result);
  }),
);
test("evaluation catches omissions and additions", () => {
  for (const edit_tasks of [
    demo.edit_tasks.slice(1),
    [...demo.edit_tasks, demo.edit_tasks[0]],
  ])
    assert.throws(() => assess(cases[2], { ...demo, edit_tasks }));
});
test("invalid shape, missing quote, rate limit, refusal, timeout", async () => {
  await assert.rejects(
    generate(example, async () => reply({})),
    /invalid output/,
  );
  await assert.rejects(
    generate("different", async () => reply(demo)),
    /quote/,
  );
  await assert.rejects(
    generate(example, async () => new Response(null, { status: 429 })),
    /rate limit/,
  );
  await assert.rejects(
    generate(example, async () =>
      Response.json({ promptFeedback: { blockReason: "SAFETY" } }),
    ),
    /declined/,
  );
  await assert.rejects(
    generate(example, async () => {
      throw new DOMException("", "TimeoutError");
    }),
    /timed out/,
  );
});
test("route rejects invalid inputs and missing credentials", async (t) => {
  t.after(() => {
    process.env.GEMINI_API_KEY = "stub";
  });
  delete process.env.GEMINI_API_KEY;
  const post = (feedback: unknown) =>
    POST(
      new Request("http://localhost/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ feedback }),
      }),
    );
  for (const value of [0, " ", "x".repeat(5001), "x".repeat(33000)])
    assert.equal((await post(value)).status, 400);
  assert.equal((await post(example)).status, 503);
});

test("rejects questions without a conflict classification", async () => {
  await assert.rejects(
    generate(example, async () =>
      reply({
        ...demo,
        clarifying_questions: [
          {
            component: "creative",
            question: "What does premium mean?",
            source_quote: "premium",
          },
        ],
      }),
    ),
    /invalid output/,
  );
});

test("all mock responses have exact evidence and consistent verdicts", async () => {
  for (const { brief, feedback } of samples) {
    assert.deepEqual(await generate(feedback, async () => reply(brief)), brief);
  }
});
test("Hinglish approval excludes the open logo, caption and schedule", async () => {
  const c = cases.find((c) => c.name === "Festival")!;
  const fixture = samples.find((s) => s.feedback === c.feedback)!;
  const brief = await generate(c.feedback, async () => reply(fixture.brief));
  assess(c, brief);
  assert.equal(
    summary(brief),
    "Approved apart from the open items below. Open: creative, caption, schedule.",
  );
  for (const component of ["creative", "caption", "schedule"] as const) {
    const line = summary({
      ...brief,
      approvals: [{ ...brief.approvals[0], component }],
    });
    assert.match(line, /No approval confirmed/);
  }
});
test("approved with an edit is rejected after exact quote validation", async () => {
  const { brief } = samples.find((s) => s.feedback === "👍")!;
  await assert.rejects(
    generate("👍 Remove logo", async () =>
      reply({
        ...brief,
        edit_tasks: [
          {
            component: "creative",
            task: "Remove logo",
            source_quote: "Remove logo",
          },
        ],
      }),
    ),
    /contradicts/,
  );
});
test("approval and schedule quotes must both be exact", async () => {
  const { brief, feedback } = samples.find((s) => s.name === "Festival post")!;
  for (const key of ["approvals", "schedule_notes"] as const) {
    const bad = structuredClone(brief);
    bad[key][0].source_quote = "invented";
    await assert.rejects(
      generate(feedback, async () => reply(bad)),
      /quote/,
    );
  }
});
test("informal confirmation is an optional statement naming the asset", () => {
  const { brief } = samples.find((s) => s.feedback === "👍")!;
  assert.equal(
    replyFor(brief, "Launch reel"),
    "Thanks! Confirming we’re going live with Launch reel and its caption as sent.",
  );
});
test("reject inconsistent verdicts", () => {
  for (const verdict of ["approved", "approved_with_changes", "none"] as const)
    assert(!consistent({ ...demo, verdict }));
  assert(
    !consistent({ ...demo, clarifying_questions: [], verdict: "unclear" }),
  );
  assert(!consistent({ ...demo, edit_tasks: [] }));
});
test("local limit resets after one minute and separates clients", () => {
  for (let i = 0; i < 30; i++) assert.equal(retrySeconds("A", 0), 0);
  assert.equal(retrySeconds("A", 1000), 59);
  assert.equal(retrySeconds("B", 1000), 0);
  assert.equal(retrySeconds("A", 60000), 0);
});

test("the endpoint responds with Retry-After once a client's window is full", async (t) => {
  const original = process.env.VERCEL;
  process.env.VERCEL = "1";
  t.after(() => {
    if (original === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = original;
  });
  for (let i = 0; i < 30; i++) retrySeconds("192.0.2.1");
  const response = await POST(
    new Request("http://localhost/api/brief", {
      method: "POST",
      headers: { "x-vercel-forwarded-for": "192.0.2.1" },
    }),
  );
  assert.equal(response.status, 429);
  assert(Number(response.headers.get("Retry-After")) > 0);
});

test("soft approval cannot override an edit or a condition", async () => {
  const { brief } = samples.find((s) => s.feedback === "Looks good")!;
  await assert.rejects(
    generate("Looks good, but remove the last frame.", async () =>
      reply({
        ...brief,
        verdict: "approved_with_changes",
        edit_tasks: [
          {
            component: "creative",
            task: "Remove the last frame",
            source_quote: "remove the last frame",
          },
        ],
      }),
    ),
    /stand alone/,
  );
  const hedged = "Looks good but let me check";
  await assert.rejects(
    generate(hedged, async () =>
      reply({
        ...brief,
        approvals: [{ ...brief.approvals[0], source_quote: hedged }],
      }),
    ),
    /stand alone/,
  );
  await assert.rejects(
    generate("Looks good", async () =>
      reply({
        ...brief,
        approvals: [{ ...brief.approvals[0], informal: false }],
      }),
    ),
    /soft positive/,
  );
});

test("a schedule note stays open even when a schedule approval is quoted", () => {
  const { brief } = samples.find((s) => s.name === "Festival post")!;
  const result = {
    ...brief,
    approvals: [{ ...brief.approvals[0], component: "schedule" as const }],
  };
  assert.equal(
    summary(result),
    "No approval confirmed. Open: creative, caption, schedule.",
  );
});

test("short client replies require existing Gmail thread context", () => {
  for (const text of [
    "👍",
    "ok",
    "Approved, go ahead",
    "Looks good",
    "Approved. No changes.",
  ]) {
    const email = {
      id: "123",
      labelIds: ["INBOX"],
      payload: {
        mimeType: "text/plain",
        headers: [{ name: "From", value: "client@example.com" }],
        body: { data: Buffer.from(text).toString("base64url") },
      },
    };
    assert.equal(feedbackMessage(email, false), undefined);
    assert.equal(feedbackMessage(email, true)?.text, text);
  }
});
