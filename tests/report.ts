// Build a readable comparison from saved runs. This never calls a provider.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases } from "./cases";
import { metrics, type Result } from "./evaluation";
import { verdicts } from "../lib/verdict";
function load(file: string, runs: number) {
  const rows: Result[] = readFileSync("eval-results/" + file + ".jsonl", "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(rows.length, cases.length * runs, file + " is incomplete");
  for (const c of cases) {
    const matches = rows.filter((r) => r.name === c.name);
    assert.deepEqual(
      matches.map((r) => r.run),
      Array.from({ length: runs }, (_, i) => i + 1),
      c.name,
    );
    assert(
      matches.every(
        (r) => r.expected === c.verdict && r.heldOut === !!c.heldOut,
      ),
    );
  }
  return rows;
}
const groups = [load("repair", 1)];
const labels = ["Flash-Lite, single pass"];
const pct = (x: number | null) =>
  x === null ? "N/A" : (100 * x).toFixed(1) + "%";
const count = (a: number, n: number) =>
  a + "/" + n + " (" + pct(n ? a / n : null) + ")";
function table(title: string, columns: string[]) {
  console.log("\n| " + [title, ...columns].join(" | ") + " |");
  console.log("| --- |" + " ---: |".repeat(columns.length));
}
function line(name: string, values: (string | number)[]) {
  console.log("| " + [name, ...values].join(" | ") + " |");
}
console.log("# Phase 1 evaluation\n");
console.log(
  "All 50 cases are synthetic. A11–A15 were held out from earlier prompt tuning. This run derives decisions from the repaired lists. The [previous run](clean-prompt.md) used a model-supplied decision after the [prompt audit](prompt-audit.md). These are development scores. See [private evaluation instructions](holdout.md) for independent testing. Earlier runs remain archived separately. The previous multi-run experiment was stopped early.",
);
table("Measure", labels);
const scores = groups.map(metrics);
function metric(
  label: string,
  read: (s: ReturnType<typeof metrics>) => string | number,
) {
  line(label, scores.map(read));
}
line(
  "Model",
  groups.map((g) => g[0].model),
);
line(
  "Prompt",
  groups.map((g) => g[0].version),
);
metric("All assertions passed", (s) => count(s.passed, s.cases));
metric("Verdict accuracy, valid answers", (s) =>
  count(s.verdictCorrect, s.valid),
);
metric("Correct verdicts, all attempts by case", (s) =>
  count(s.verdictCorrect, s.cases),
);
metric("Approval precision", (s) => pct(s.precision));
metric("Approval recall", (s) => pct(s.recall));
metric("Approval F1", (s) => pct(s.f1));
metric("True positives / false negatives", (s) => s.tp + " / " + s.fn);
metric(
  "False approvals",
  (s) => s.fp + " of " + s.negatives + " non-approval cases",
);
metric("Wrong answers", (s) => s.wrong);
metric("Rejected answers", (s) => s.invalid);
metric("Provider failures after retry", (s) => s.provider);
metric("Retries", (s) => s.retries);
metric("Mean latency per request", (s) => Math.round(s.meanMs || 0) + " ms");
metric("Reported total tokens", (s) => (s.metered ? s.tokens : "N/A"));
metric("Requests with token counts", (s) => s.metered + "/" + s.attempts);
line(
  "Holdout full passes",
  groups.map((g) => {
    const s = metrics(g.filter((r) => r.heldOut));
    return count(s.passed, s.cases);
  }),
);
for (const verdict of verdicts) {
  line(
    "Correct " + verdict,
    groups.map((g) => {
      const s = metrics(g.filter((r) => r.expected === verdict));
      return count(s.verdictCorrect, s.cases);
    }),
  );
}
console.log(
  "\nApproval detection treats approved and approved_with_changes as positive. Precision, recall and F1 use valid outputs only. False approvals use all expected negatives as denominator. Full passes include all required evidence, task, schedule, conflict and informal checks for the case. Rejected responses fail validation. Provider failures have no usable answer after a retry. Latency includes individual failed and retried requests, excluding delays between calls. Token totals use provider counts only. Missing usage is unknown.",
);
console.log("\n## Per-case reliability");
table("Case", ["Outcome", "Expected", "Returned"]);
for (const row of groups[0]) {
  line(row.name, [row.outcome, row.expected, row.actual?.verdict ?? "—"]);
}
console.log("\n## Failures\n");
groups.forEach((group, i) => {
  for (const r of group.filter((r) => r.outcome !== "pass")) {
    console.log(
      "- " +
        labels[i] +
        " (run " +
        r.run +
        "), **" +
        r.name +
        "** — " +
        r.outcome +
        ". Expected " +
        r.expected +
        ", got " +
        (r.actual?.verdict || "no accepted verdict") +
        ". " +
        r.reason?.split("\n")[0],
    );
  }
});
console.log(
  "\nValidated responses and request timings are in [repair.jsonl](repair.jsonl). Rebuild the report with `npx tsx tests/report.ts`.",
);
