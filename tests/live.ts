import { loadHoldout } from "./holdout";
import { appendFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { type Case, cases, assess } from "./cases";
import { generate, PROMPT_VERSION } from "../lib/gemini";
import { verdicts } from "../lib/verdict";
import { evaluateRequest, metrics, type Result } from "./evaluation";

async function run() {
  if (!process.env.GEMINI_API_KEY) throw Error("Set GEMINI_API_KEY first");
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const privateRun = process.env.HOLDOUT_FILE !== undefined;
  const runs = privateRun ? 1 : Number(process.env.EVAL_RUNS || 1);
  const interval = Number(process.env.EVAL_INTERVAL_MS || 4100);
  const file = privateRun ? undefined : process.env.EVAL_LOG;
  if (file) writeFileSync(file, "", { flag: "wx" });
  const selected = privateRun
    ? loadHoldout(process.env.HOLDOUT_FILE!)
    : cases.filter((c) => process.env.EVAL_SET !== "development" || !c.heldOut);
  const rows: Result[] = [];
  async function evaluate(c: Case, run: number) {
    const row: Result = {
      model,
      version: PROMPT_VERSION,
      run,
      name: c.name,
      heldOut: !!c.heldOut,
      expected: c.verdict,
      attempts: [],
      outcome: "pass",
    };
    try {
      row.actual = await evaluateRequest(
        (attempt) =>
          generate(c.feedback, async (url, init) => {
            const response = await fetch(url, init);
            attempt.status = response.status;
            if (response.status === 429) {
              const info = await response
                .clone()
                .json()
                .catch(() => null);
              attempt.retryDelay = info?.error?.details?.find(
                (d: { retryDelay?: string }) => d.retryDelay,
              )?.retryDelay;
            }
            if (response.ok) {
              const payload = await response.clone().json();
              const usage = payload.usageMetadata;
              attempt.model = payload.modelVersion;
              attempt.input = usage?.promptTokenCount;
              attempt.output = usage?.candidatesTokenCount;
              attempt.total = usage?.totalTokenCount;
            }
            return response;
          }),
        row.attempts,
      );
      assess(c, row.actual);
    } catch (error) {
      row.reason = error instanceof Error ? error.message : "Unknown error";
      row.outcome = row.actual
        ? "wrong"
        : row.attempts.at(-1)?.providerFailure
          ? "provider"
          : "invalid";
      process.exitCode = 1;
    }
    rows.push(row);
    if (file) appendFileSync(file, JSON.stringify(row) + "\n");
    if (!privateRun)
      console.log(
        run,
        c.name,
        row.outcome,
        row.reason || "",
        JSON.stringify(row.actual),
      );
  }
  // Bound simultaneous calls, and space out starts even when responses are slow.
  const concurrency = Number(process.env.EVAL_CONCURRENCY || 1);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4)
    throw Error("Choose 1–4 concurrent calls");
  let nextStart = 0;
  for (let run = 1; run <= runs; run++) {
    const pending = new Set<Promise<void>>();
    for (const c of selected) {
      if (pending.size >= concurrency) await Promise.race(pending);
      await delay(Math.max(0, nextStart - Date.now()));
      nextStart = Date.now() + interval;
      const job = evaluate(c, run);
      pending.add(job);
      job.then(() => pending.delete(job));
    }
    await Promise.all(pending);
  }
  const stats = metrics(rows);
  if (privateRun) {
    console.log(JSON.stringify(stats));
    return;
  }
  for (const v of verdicts) {
    const group = rows.filter((r) => r.expected === v);
    console.log(
      v,
      group.filter((r) => r.actual?.verdict === v).length,
      "/",
      group.length,
    );
  }
  let wrongFlags = 0,
    componentMatches = 0;
  for (const c of selected) {
    const group = rows.filter((r) => r.name === c.name);
    console.log(
      c.name,
      group.filter((r) => r.outcome === "pass").length,
      "/",
      runs,
    );
    for (const row of group) {
      if (!row.actual) continue;
      const approvals = row.actual.approvals;
      if (
        approvals
          .map((a) => a.component)
          .sort()
          .join() === [...c.components].sort().join()
      )
        componentMatches++;
      wrongFlags += approvals.filter((a) => a.informal !== c.informal).length;
    }
  }
  console.log({
    model,
    PROMPT_VERSION,
    componentMatches,
    wrongFlags,
    ...stats,
  });
  console.log(
    "False approvals:",
    stats.fp,
    "of",
    stats.negatives,
    "non-approval cases",
  );
}
void run().catch((error) => {
  console.error(
    process.env.HOLDOUT_FILE !== undefined
      ? "Holdout run failed. Check the external JSON format and configuration."
      : error,
  );
  process.exitCode = 1;
});
