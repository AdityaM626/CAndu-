# Private evaluation

From the repo root, run the following with your own path.

```sh
HOLDOUT_FILE="$HOME/private/holdout.json" npm run eval:live
```

Use a nonempty JSON array of objects matching [Case](../tests/cases.ts). The required keys are `name`, `feedback`, `verdict`, `components` (approved components only) and `informal`. Use JSON strings for the case-insensitive regular expression sources in `schedule` and `forbidden`, without enclosing slashes or flags. Double backslashes in JSON. Each evidence entry is an array of three strings giving the result list, component and literal evidence fragment.

Only the external cases run, once each, with one retry for provider failures. The runner ignores EVAL_SET, EVAL_LOG and EVAL_RUNS. Invalid files fail before any calls. The runner sends feedback to Gemini for processing. Expected answers stay local. It emits aggregate metrics only and exits nonzero if any case fails. No results file is written. To suppress npm's own command banner, use `npm run --silent eval:live`.

The total `passed` counts cases satisfying every assertion. Verdict accuracy is `verdictCorrect / valid` among accepted answers. Approval precision, recall and F1 treat both approval verdicts as positive. False approvals are `fp` of `negatives` expected non-approval cases. Check `invalid` and `provider` separately for missing predictions.
