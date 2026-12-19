import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "../lib/gemini";
import { demo, example } from "../lib/demo";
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
cases.forEach((c, i) =>
  test(c[0], async () => {
    const [, feedback] = c;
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
              edit_tasks: tasks.map((task) => ({ task, source_quote: task })),
              clarifying_questions: questions.map((question) => ({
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
          { question: "What does premium mean?", source_quote: "premium" },
        ],
      }),
    ),
    /invalid output/,
  );
});
