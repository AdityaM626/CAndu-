import { setTimeout as delay } from "node:timers/promises";
import { cases, assess } from "./cases";
import { generate, PROMPT_VERSION } from "../lib/gemini";
import { verdicts, type Verdict } from "../lib/verdict";
function approval(v: Verdict) {
  return v === "approved" || v === "approved_with_changes";
}
async function run() {
  if (!process.env.GEMINI_API_KEY) throw Error("Set GEMINI_API_KEY first");
  console.log(
    PROMPT_VERSION,
    process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  );
  let componentMatches = 0;
  let falseApprovals = 0,
    wrongFlags = 0,
    passed = 0,
    errors = 0;
  const correct = new Map<Verdict, number>();
  for (const c of cases) {
    let actual = "no valid response";
    try {
      await delay(4100);
      const result = await generate(c.feedback).catch(async (error) => {
        if (error.status !== 429) throw error;
        console.log("Rate limited, retrying once after one minute", c.name);
        await delay(61000);
        return generate(c.feedback);
      });
      actual = result.verdict;
      const components = result.approvals.map((a) => a.component).sort();
      if (components.join(",") === [...c.components].sort().join(","))
        componentMatches++;
      console.log("RESULT", c.name, JSON.stringify(result));
      if (actual === c.verdict)
        correct.set(c.verdict, (correct.get(c.verdict) || 0) + 1);
      if (!approval(c.verdict) && approval(result.verdict)) falseApprovals++;
      wrongFlags += result.approvals.filter(
        (a) => a.informal !== c.informal,
      ).length;
      assess(c, result);
      passed++;
      console.log("PASS", c.name);
    } catch (e) {
      if (actual === "no valid response") errors++;
      console.error(
        "FAIL",
        c.name,
        "expected",
        c.verdict,
        "got",
        actual,
        e instanceof Error ? e.message : e,
      );
      process.exitCode = 1;
    }
  }
  for (const v of verdicts) {
    const total = cases.filter((c) => c.verdict === v).length;
    console.log(v, correct.get(v) || 0, "/", total);
  }
  console.log({
    total: cases.length,
    passed,
    componentMatches,
    errors,
    falseApprovals,
    wrongFlags,
  });
}
void run();
