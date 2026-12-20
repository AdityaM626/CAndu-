import { setTimeout as delay } from "node:timers/promises";
import type { Verdict } from "../lib/verdict";
import type { Brief } from "../lib/demo";

export type Attempt = {
  ms: number;
  status?: number;
  model?: string;
  input?: number;
  output?: number;
  total?: number;
  error?: string;
  providerFailure?: boolean;
  retryDelay?: string;
};
export type Result = {
  model: string;
  version: string;
  run: number;
  name: string;
  heldOut: boolean;
  expected: Verdict;
  actual?: Brief;
  attempts: Attempt[];
  outcome: "pass" | "wrong" | "provider" | "invalid";
  reason?: string;
};
export function approval(v?: Verdict) {
  return v === "approved" || v === "approved_with_changes";
}

// Retry transport and HTTP failures once. A rejected answer must stay a failure.
export async function evaluateRequest(
  call: (attempt: Attempt) => Promise<Brief>,
  attempts: Attempt[],
  pause: (ms: number) => Promise<void> = delay,
) {
  for (let i = 0; i < 2; i++) {
    const attempt: Attempt = { ms: 0 };
    attempts.push(attempt);
    const start = performance.now();
    try {
      const result = await call(attempt);
      attempt.ms = Math.round(performance.now() - start);
      return result;
    } catch (error) {
      attempt.ms = Math.round(performance.now() - start);
      attempt.error =
        error instanceof Error ? error.message : "Unknown failure";
      const status = (error as { status?: number }).status;
      const provider =
        status === 504 ||
        (attempt.status !== undefined && attempt.status >= 400) ||
        (attempt.status === undefined && status === 502);
      attempt.providerFailure = provider;
      if (!provider || i === 1) throw error;
      await pause(attempt.status === 429 ? 61000 : 1500);
    }
  }
  throw Error("No result");
}

export function metrics(rows: Result[]) {
  const valid = rows.filter((r) => r.actual);
  const negatives = rows.filter((r) => !approval(r.expected));
  const tp = valid.filter(
    (r) => approval(r.expected) && approval(r.actual?.verdict),
  ).length;
  const fp = negatives.filter((r) => approval(r.actual?.verdict)).length;
  const fn = valid.filter(
    (r) => approval(r.expected) && !approval(r.actual?.verdict),
  ).length;
  const attempts = rows.flatMap((r) => r.attempts);
  const measured = attempts.filter((a) => a.total !== undefined);
  const ratio = (n: number, d: number) => (d ? n / d : null);
  return {
    cases: rows.length,
    passed: rows.filter((r) => r.outcome === "pass").length,
    wrong: rows.filter((r) => r.outcome === "wrong").length,
    invalid: rows.filter((r) => r.outcome === "invalid").length,
    provider: rows.filter((r) => r.outcome === "provider").length,
    retries: attempts.length - rows.length,
    verdictCorrect: valid.filter((r) => r.actual?.verdict === r.expected)
      .length,
    valid: valid.length,
    tp,
    fp,
    fn,
    negatives: negatives.length,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    meanMs: ratio(
      attempts.reduce((n, a) => n + a.ms, 0),
      attempts.length,
    ),
    tokens: measured.reduce((n, a) => n + a.total!, 0),
    metered: measured.length,
    attempts: attempts.length,
  };
}
