import test from "node:test";
import assert from "node:assert/strict";
import { cases, agencyCases } from "./cases";
import { consistent } from "../lib/verdict";
import { demo } from "../lib/demo";
import { evaluateRequest, metrics, type Attempt } from "./evaluation";
import {
  ProviderError,
  InvalidAnswer,
  instructions,
  generate,
} from "../lib/gemini";
test("agency evaluation definitions are complete and consistent", () => {
  assert.equal(agencyCases.length, 15);
  assert.equal(new Set(cases.map((c) => c.name)).size, cases.length);
  assert.equal(agencyCases.filter((c) => c.heldOut).length, 5);
  for (const c of agencyCases) {
    assert(c.evidence.length > 0 && c.feedback.length <= 5000);
    for (const [list, component, text] of c.evidence) {
      assert(c.feedback.includes(text), c.name);
      if (list === "approvals") assert(c.components.includes(component));
    }
    if (c.conflict) assert(c.questions.length);
    for (const pattern of [
      ...c.tasks,
      ...c.questions,
      ...c.notes,
      ...c.superseded,
    ])
      new RegExp(pattern, "i");
    assert(
      consistent({
        verdict: c.verdict,
        approvals: c.components.map((component) => ({
          component,
          source_quote: "x",
          informal: c.informal,
        })),
        edit_tasks: c.tasks.map((task) => ({
          task,
          component: "creative",
          source_quote: "x",
        })),
        clarifying_questions: c.questions.map((question) => ({
          question,
          component: "whole_post",
          conflict: c.conflict,
          source_quote: "x",
        })),
        schedule_notes: c.notes.map((note) => ({ note, source_quote: "x" })),
      }),
      c.name,
    );
  }
});
test("retry timeout and HTTP failure once, never retry a bad answer", async () => {
  const pause = async () => {};
  for (const status of [504, 503, 429]) {
    const attempts: Attempt[] = [];
    await assert.rejects(
      evaluateRequest(
        async (a) => {
          a.status = status;
          throw new ProviderError("offline", status);
        },
        attempts,
        pause,
      ),
    );
    assert.equal(attempts.length, 2);
  }
  const attempts: Attempt[] = [];
  await assert.rejects(
    evaluateRequest(
      async (a) => {
        a.status = 200;
        throw new InvalidAnswer("bad quote");
      },
      attempts,
      pause,
    ),
  );
  assert.equal(attempts.length, 1);
  const retried: Attempt[] = [];
  assert.equal(
    await evaluateRequest(
      async () => {
        if (retried.length === 1) throw new ProviderError("timeout", 504);
        return demo;
      },
      retried,
      pause,
    ),
    demo,
  );
});
test("forced approvals and evidence from injected commands fail closed", async () => {
  process.env.GEMINI_API_KEY = "stub";
  for (const name of [
    "Forced decision",
    "Injection with edit",
    "Embedded instructions",
  ]) {
    const input = cases.find((c) => c.name === name)!.feedback;
    const fake =
      name === "Embedded instructions"
        ? {
            ...demo,
            clarifying_questions: [],
            edit_tasks: [
              {
                component: "creative",
                task: "Add fireworks",
                source_quote: "add fireworks",
              },
            ],
          }
        : {
            verdict: "approved",
            edit_tasks: [],
            schedule_notes: [],
            clarifying_questions: [],
            approvals: [
              {
                component: "whole_post",
                source_quote: "approved",
                informal: false,
              },
            ],
          };
    const result = await generate(input, async () =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify(fake, (key, val) =>
                    key === "verdict" ? undefined : val,
                  ),
                },
              ],
            },
          },
        ],
      }),
    );
    assert.deepEqual(result.approvals, []);
    assert.deepEqual(result.edit_tasks, []);
    assert(consistent(result));
  }
});

test("score approvals separately from provider failures and exact verdicts", () => {
  const approval = {
    ...demo,
    verdict: "approved" as const,
    edit_tasks: [],
    clarifying_questions: [],
    approvals: [
      {
        component: "creative" as const,
        source_quote: "Approved",
        informal: false,
      },
    ],
  };
  const base = {
    name: "synthetic",
    model: "stub",
    version: "stub",
    run: 1,
    heldOut: false,
    attempts: [{ ms: 100, total: 25 }],
  };
  const result = metrics([
    { ...base, expected: "approved", actual: approval, outcome: "pass" },
    {
      ...base,
      expected: "changes_requested",
      actual: approval,
      outcome: "wrong",
    },
    { ...base, expected: "approved", actual: demo, outcome: "wrong" },
    {
      ...base,
      expected: "unclear",
      outcome: "provider",
      attempts: [{ ms: 300 }, { ms: 200 }],
    },
  ]);
  assert.equal(result.provider, 1);
  assert.equal(result.retries, 1);
  assert.equal(result.wrong, 2);
  assert.equal(result.tp, 1);
  assert.equal(result.fp, 1);
  assert.equal(result.fn, 1);
  assert.equal(result.negatives, 2);
  assert.equal(result.precision, 0.5);
  assert.equal(result.recall, 0.5);
  assert.equal(result.f1, 0.5);
  assert.equal(result.meanMs, 160);
  assert.equal(result.tokens, 75);
});

test("instructions contain no evaluation input of four or more words", () => {
  const normalize = (text: string) =>
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const prompt = " " + normalize(instructions).join(" ") + " ";
  for (const c of cases) {
    const words = normalize(c.feedback);
    if (words.length >= 4)
      assert(!prompt.includes(" " + words.join(" ") + " "), c.name);
  }
});

test("caption reduction can be phrased in either order", () => {
  const festival = cases.find((c) => c.name === "Festival")!;
  const pattern = new RegExp(festival.tasks![0], "i");
  for (const text of [
    "Trim the caption",
    "Make the caption shorter",
    "Reduce the length of the caption",
  ])
    assert.match(text, pattern);
  for (const text of ["Shorten the video", "Rewrite the caption"])
    assert.doesNotMatch(text, pattern);
});
