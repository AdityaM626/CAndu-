import { feedbackMessage } from "../lib/gmail";
import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "../lib/gemini";
import { summary, consistent, deriveVerdict } from "../lib/verdict";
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
        content: {
          parts: [
            {
              text: JSON.stringify(value, (key, val) =>
                key === "verdict" ? undefined : val,
              ),
            },
          ],
        },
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
      assert(
        !("verdict" in payload.generationConfig.responseJsonSchema.properties),
      );
      assert.doesNotMatch(payload.systemInstruction.parts[0].text, /verdict/i);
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
    "Approved apart from the open items below. Still to resolve: the video or design, the caption.",
  );
  for (const component of ["creative", "caption", "schedule"] as const) {
    const line = summary({
      ...brief,
      approvals: [{ ...brief.approvals[0], component }],
    });
    assert.match(line, /No approval confirmed/);
  }
});
test("Festival keeps every supported item when a second informal approval is removed", async () => {
  const c = cases.find((c) => c.name === "Festival")!;
  const { brief } = samples.find((s) => s.feedback === c.feedback)!;
  const result = await generate(c.feedback, async () =>
    reply({
      ...brief,
      approvals: [
        ...brief.approvals,
        {
          component: "whole_post",
          informal: true,
          source_quote: "Looks good 👍",
        },
      ],
    }),
  );
  assert.deepEqual(result, brief);
  assess(c, result);
});

test("derive all verdicts from the lists", () => {
  const approved = samples.find((s) => s.feedback === "👍")!.brief.approvals;
  for (const approvals of [[], approved])
    for (const edit_tasks of [[], demo.edit_tasks])
      for (const clarifying_questions of [[], demo.clarifying_questions])
        for (const schedule_notes of [
          [],
          [{ note: "Later", source_quote: "Later" }],
        ]) {
          const lists = {
            approvals,
            edit_tasks,
            clarifying_questions,
            schedule_notes,
          };
          const verdict = deriveVerdict(lists);
          if (
            !approvals.length &&
            !edit_tasks.length &&
            !clarifying_questions.length &&
            schedule_notes.length
          )
            assert.equal(verdict, "unclear");
          else assert(consistent({ ...lists, verdict }));
          if (!approvals.length && edit_tasks.length)
            assert.equal(verdict, "changes_requested");
        }
});

test("approval and schedule quotes must both be exact", async () => {
  const { brief, feedback } = samples.find((s) => s.name === "Festival post")!;
  for (const key of ["approvals", "schedule_notes"] as const) {
    const bad = structuredClone(brief);
    bad[key][0].source_quote = "invented";
    const partial = await generate(feedback, async () => reply(bad));
    assert.equal(partial.verdict, "unclear");
    assert.equal(partial[key].length, 0);
    assert.equal(partial.evidence_review?.[0].kind, key);
    assert.deepEqual(partial.edit_tasks, brief.edit_tasks);
    assert.equal(consistent(partial), false);
    assert.ok(!JSON.stringify(partial).includes("invented"));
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
  for (const text of [
    "Looks good but let me check",
    "Maybe yes",
    "Looks good today",
  ]) {
    const source_quote = text.endsWith("today") ? "Looks good" : text;
    const fixed = await generate(text, async () =>
      reply({ ...brief, approvals: [{ ...brief.approvals[0], source_quote }] }),
    );
    assert.equal(fixed.verdict, "unclear");
    assert.deepEqual(fixed.approvals, []);
    assert.deepEqual(fixed.clarifying_questions, [
      {
        component: "whole_post",
        conflict: false,
        question: "Could you confirm what you approve?",
        source_quote: text,
      },
    ]);
  }
  const source_quote = "Looks good";
  for (const extra of [
    { edit_tasks: [{ component: "creative", task: "Crop", source_quote }] },
    {
      clarifying_questions: [
        {
          component: "creative",
          question: "Which?",
          conflict: false,
          source_quote,
        },
      ],
    },
    { schedule_notes: [{ note: "Later", source_quote }] },
  ]) {
    const fixed = await generate(source_quote, async () =>
      reply({ ...brief, ...extra }),
    );
    assert.deepEqual(fixed.approvals, []);
    assert(consistent(fixed));
    assert.equal(
      fixed.verdict,
      extra.edit_tasks ? "changes_requested" : "unclear",
    );
    for (const [key, items] of Object.entries(extra))
      assert.deepEqual(fixed[key as keyof typeof fixed], items);
  }
  await assert.rejects(
    generate("Looks good", async () =>
      reply({
        ...brief,
        approvals: [{ ...brief.approvals[0], informal: false }],
      }),
    ),
    /casual response/,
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
    "No approval confirmed. Still to resolve: the video or design, the caption.",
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

test("schedule never appears in the summary", () => {
  const brief = {
    ...demo,
    verdict: "approved" as const,
    edit_tasks: [],
    clarifying_questions: [],
    approvals: [
      {
        component: "creative" as const,
        informal: false,
        source_quote: "Artwork approved",
      },
    ],
  };
  assert.equal(
    summary(brief),
    "Approved: the video or design. Still to resolve: the caption.",
  );
  assert.equal(
    summary({
      ...brief,
      approvals: [{ ...brief.approvals[0], component: "caption" }],
    }),
    "Approved: the caption. Still to resolve: the video or design.",
  );
  assert.doesNotMatch(
    summary({
      ...brief,
      schedule_notes: [{ note: "Hold", source_quote: "Hold" }],
    }),
    /schedule/,
  );
  assert.doesNotMatch(
    summary({
      ...brief,
      approvals: [{ ...brief.approvals[0], component: "schedule" }],
    }),
    /schedule/,
  );
  assert.doesNotMatch(
    summary({
      ...brief,
      clarifying_questions: [
        {
          component: "schedule",
          question: "When?",
          source_quote: "When?",
          conflict: false,
        },
      ],
    }),
    /schedule/,
  );
});

import { sampleChat, parseChat, sampleBrief } from "../lib/whatsapp";
test("dispute example and currency repair preserve price evidence", async () => {
  const rows = parseChat(sampleChat),
    feedback = rows[2].text;
  const b = sampleBrief(feedback)!;
  assert.equal(b.verdict, "approved_with_changes");
  assert.equal(
    b.approvals[0].source_quote,
    "Baaki sab final hai, post kar do aaj.",
  );
  assert.equal(b.schedule_notes[0].note, "Publish today.");
  assert.equal(b.edit_tasks.length, 1);
  assert.equal(
    b.edit_tasks[0].task,
    "Correct the price on slide 3 from ₹549 to ₹599.",
  );
  assert.equal(sampleBrief(rows[6].text), undefined);
  const stripped = {
    ...b,
    edit_tasks: [
      {
        ...b.edit_tasks[0],
        task: "Correct the price on slide 3 from 549 to 599.",
      },
    ],
  };
  assert.deepEqual(await generate(feedback, async () => reply(stripped)), b);
});

import { evidenceMatcher } from "../lib/evidence";
import { snapshot } from "../lib/records";

test("Gmail plain text keeps hard wraps, nonbreaking spaces and typos exactly", async () => {
  const raw =
    "Hi team,\r\nPlease update the\r\nposter\u00a0design, it's not upto the mark.\r\n\r\nOn Monday Ravi wrote:\r\n> Approved";
  const email = feedbackMessage(
    {
      id: "test",
      labelIds: ["INBOX"],
      payload: {
        headers: [{ name: "From", value: "test@example.test" }],
        parts: [
          {
            mimeType: "text/plain",
            body: { data: Buffer.from(raw).toString("base64url") },
          },
          {
            mimeType: "text/html",
            body: {
              data: Buffer.from("<p>different</p>").toString("base64url"),
            },
          },
        ],
      },
    },
    false,
  )!;
  assert.equal(email.text, raw.split("\r\n\r\n")[0]);
  let count = 0;
  const result = await generate(email.text, async () => {
    count++;
    return reply({
      approvals: [],
      schedule_notes: [],
      clarifying_questions: [],
      edit_tasks: [
        {
          task: "Update design",
          component: "creative",
          source_quote:
            "Please update the poster design, it's not upto the mark.",
        },
      ],
    });
  });
  assert.equal(count, 1);
  assert.equal(result.edit_tasks[0].source_quote, email.text.slice(10));
  assert.equal(evidenceMatcher(email.text)("Approved"), undefined);
});

test("only canonical Unicode and whitespace vary, never spelling, case, negation or punctuation", () => {
  const match = evidenceMatcher(
    "Cafe\u0301\t  ka logo chhota karo… ₹599! Unapproved. 👩‍💻",
  );
  assert.equal(match("Café ka logo"), "Cafe\u0301\t  ka logo");
  for (const quote of [
    "Cafe",
    "chota karo",
    "chhota karo...",
    "₹549!",
    "₹599?",
    "approved",
    "UnApproved",
    "👩",
    "unrelated",
    " ",
    "ka logo karo",
    "chhota\u200bkaro",
    "₹５９９",
  ])
    assert.equal(match(quote), undefined, quote);
});

test("two targeted corrections preserve supported items and never accept corrected Hinglish", async () => {
  const text =
    "Logo hatao! Price galat haii, theek kar do. Caption mat badalna.";
  const data = {
    approvals: [],
    schedule_notes: [],
    clarifying_questions: [],
    edit_tasks: [
      {
        component: "creative",
        task: "Remove logo",
        source_quote: "Logo hatao!",
      },
      {
        component: "creative",
        task: "Fix price",
        source_quote: "Price galat hai, theek kar do.",
      },
      {
        component: "caption",
        task: "Keep caption",
        source_quote: "Caption mat badalna!",
      },
    ],
  };
  const requests: any[] = [];
  const output = await generate(text, async (_, init) => {
    const body = JSON.parse(String(init?.body));
    requests.push(body);
    if (requests.length === 1) return reply(data);
    return reply({
      quotes:
        requests.length === 2
          ? [
              { id: 0, source_quote: "Price galat haii, theek kar do." },
              { id: 1, source_quote: "Caption mat badalna!" },
            ]
          : [{ id: 1, source_quote: "Caption mat badalna." }],
    });
  });
  assert.equal(requests.length, 3);
  const inputs = requests.map((r) => JSON.parse(r.contents[0].parts[0].text));
  assert.deepEqual(
    inputs.map((i) => i.feedback),
    [text, text, text],
  );
  assert.deepEqual(
    inputs.slice(1).map((i) => i.failed.length),
    [2, 1],
  );
  assert.match(requests[1].systemInstruction.parts[0].text, /verbatim/);
  assert.ok(output.edit_tasks.every((t) => text.includes(t.source_quote)));
  assert.equal(output.evidence_review, undefined);
});
test("persistent invalid evidence is quarantined and cannot upgrade an approval", async () => {
  const text = "Cover approved. Please crop it.";
  const lists = {
    approvals: [
      {
        component: "creative",
        informal: false,
        source_quote: "Cover approved.",
      },
    ],
    schedule_notes: [],
    clarifying_questions: [],
    edit_tasks: [
      { component: "creative", task: "Add a logo", source_quote: "Add logo!" },
    ],
  };
  let calls = 0;
  const b = await generate(text, async () =>
    ++calls === 1
      ? reply(lists)
      : reply({ quotes: [{ id: 0, source_quote: "Invented" }] }),
  );
  assert.equal(calls, 3);
  assert.equal(b.verdict, "unclear");
  assert.equal(b.edit_tasks.length, 0);
  assert.equal(b.evidence_review?.[0].kind, "edit_tasks");
  assert.ok(!JSON.stringify(b).includes("Invented"));
  assert.equal(consistent(b), false);
  assert.throws(
    () =>
      snapshot({
        live: true,
        asset: "Cover",
        feedback: text,
        brief: b,
        done: [],
      }),
    /unverified/,
  );
});

test("blank evidence can be repaired once, while unmatched and duplicate IDs cannot replace it", async () => {
  const text = "Please crop the image.";
  const lists = {
    edit_tasks: [{ component: "creative", task: "Crop", source_quote: "" }],
    approvals: [],
    clarifying_questions: [],
    schedule_notes: [],
  };
  let n = 0;
  const result = await generate(text, async () =>
    ++n === 1
      ? reply(lists)
      : reply({ quotes: [{ id: 0, source_quote: text }] }),
  );
  assert.equal(n, 2);
  assert.equal(result.edit_tasks[0].source_quote, text);
  n = 0;
  await assert.rejects(
    generate(text, async () =>
      ++n === 1
        ? reply(lists)
        : reply({
            quotes: [
              { id: 0, source_quote: text },
              { id: 0, source_quote: text },
              { id: 3, source_quote: text },
            ],
          }),
    ),
    /No evidence quote/,
  );
  assert.equal(n, 3);
});
