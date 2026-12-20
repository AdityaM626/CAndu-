import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadHoldout } from "./holdout";

test("external synthetic cases replace built-ins and suppress all case logging", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "synthetic-eval-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "fixture.json");
  const log = join(dir, "forbidden.log");
  const mock = join(dir, "mock.cjs");
  writeFileSync(
    mock,
    `global.fetch = async () => Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({
    verdict:"none", approvals:[], edit_tasks:[], schedule_notes:[], clarifying_questions:[]
  })}]}}]});`,
  );
  const run = () =>
    spawnSync(
      process.execPath,
      ["--require", mock, "--import", "tsx", "tests/live.ts"],
      {
        encoding: "utf8",
        timeout: 5000,
        env: {
          ...process.env,
          GEMINI_API_KEY: "dummy",
          HOLDOUT_FILE: file,
          EVAL_LOG: log,
          EVAL_RUNS: "3",
          EVAL_INTERVAL_MS: "0",
          EVAL_SET: "development",
        },
      },
    );
  writeFileSync(
    file,
    JSON.stringify([
      {
        name: "secret-case",
        feedback: "private sample",
        verdict: "approved",
        components: ["whole_post"],
        informal: false,
        heldOut: true,
        forbidden: "missing",
        schedule: "monday",
      },
    ]),
  );
  assert(loadHoldout(file)[0].schedule?.test("Monday"));
  const result = run();
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "");
  const totals = JSON.parse(result.stdout);
  assert.equal(totals.cases, 1);
  assert.equal(totals.wrong, 1);
  assert(
    Object.values(totals).every((v) => v === null || typeof v === "number"),
  );
  assert(!existsSync(log));
  writeFileSync(file, '[{"private sample":');
  const bad = run();
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, "");
  assert.doesNotMatch(bad.stderr, /private sample|fixture.json/);
  assert.throws(() => loadHoldout("package.json"));
});
