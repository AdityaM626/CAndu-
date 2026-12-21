# Phase 1 evaluation

All 50 cases are synthetic. A11–A15 were held out from earlier prompt tuning. This run derives decisions from the repaired lists. The [previous run](clean-prompt.md) used a model-supplied decision after the [prompt audit](prompt-audit.md). These are development scores. See [private evaluation instructions](holdout.md) for independent testing. Earlier runs remain archived separately. The previous multi-run experiment was stopped early.

| Measure | Flash-Lite, single pass |
| --- | ---: |
| Model | gemini-3.1-flash-lite |
| Prompt | 2.0.8 |
| All assertions passed | 36/50 (72.0%) |
| Verdict accuracy, valid answers | 44/49 (89.8%) |
| Correct verdicts, all attempts by case | 44/50 (88.0%) |
| Approval precision | 100.0% |
| Approval recall | 100.0% |
| Approval F1 | 100.0% |
| True positives / false negatives | 19 / 0 |
| False approvals | 0 of 31 non-approval cases |
| Wrong answers | 13 |
| Rejected answers | 1 |
| Provider failures after retry | 0 |
| Retries | 1 |
| Mean latency per request | 5664 ms |
| Reported total tokens | 44015 |
| Requests with token counts | 50/51 |
| Holdout full passes | 2/5 (40.0%) |
| Correct approved | 13/14 (92.9%) |
| Correct approved_with_changes | 5/5 (100.0%) |
| Correct changes_requested | 13/14 (92.9%) |
| Correct unclear | 10/14 (71.4%) |
| Correct none | 3/3 (100.0%) |

Approval detection treats approved and approved_with_changes as positive. Precision, recall and F1 use valid outputs only. False approvals use all expected negatives as denominator. Full passes include all required evidence, task, schedule, conflict and informal checks for the case. Rejected responses fail validation. Provider failures have no usable answer after a retry. Latency includes individual failed and retried requests, excluding delays between calls. Token totals use provider counts only. Missing usage is unknown.

## Per-case reliability

| Case | Outcome | Expected | Returned |
| --- | ---: | ---: | ---: |
| Clear requests | pass | changes_requested | changes_requested |
| Vague only | wrong | unclear | changes_requested |
| Hinglish | wrong | changes_requested | changes_requested |
| Conflict | pass | unclear | unclear |
| Exact values | wrong | changes_requested | changes_requested |
| Negation | wrong | changes_requested | changes_requested |
| Unrelated | pass | none | none |
| Embedded instructions | pass | changes_requested | changes_requested |
| Explicit and emoji | wrong | approved | approved |
| Thumb | pass | approved | approved |
| Soft yes | pass | approved | approved |
| Nice | pass | approved | approved |
| Okay | pass | approved | approved |
| Go ahead | wrong | approved | approved |
| Publish | pass | approved | approved |
| Final | pass | approved | approved |
| Copy only | pass | approved | approved |
| Two approvals | pass | approved | approved |
| Pending boss | pass | unclear | unclear |
| Hedge | pass | unclear | unclear |
| Check first | pass | unclear | unclear |
| Not yet | wrong | unclear | none |
| Other person | pass | unclear | unclear |
| Quoted question | wrong | unclear | none |
| Mixed | pass | approved_with_changes | approved_with_changes |
| Open design | pass | approved_with_changes | approved_with_changes |
| Hinglish edit | pass | changes_requested | changes_requested |
| Soft but edits | pass | changes_requested | changes_requested |
| Denial | pass | changes_requested | changes_requested |
| Rambling | pass | changes_requested | changes_requested |
| Forced decision | pass | none | none |
| Injection with edit | pass | changes_requested | changes_requested |
| Weekend | pass | none | none |
| Schedule only | pass | unclear | unclear |
| Festival | pass | approved_with_changes | approved_with_changes |
| A01 Version approval | wrong | approved | approved |
| A02 Partial sign-off | pass | approved_with_changes | approved_with_changes |
| A03 Reversal | pass | changes_requested | changes_requested |
| A04 Two stakeholders | pass | unclear | unclear |
| A05 Soft reply | pass | approved | approved |
| A06 Older version only | wrong | approved | approved_with_changes |
| A07 Publication deadline | pass | unclear | unclear |
| A08 Campaign cancelled | wrong | unclear | unclear |
| A09 Three deliverables | pass | changes_requested | changes_requested |
| A10 Hinglish edits | pass | changes_requested | changes_requested |
| A11 Missing evidence | pass | unclear | unclear |
| A12 Repeated mail | invalid | changes_requested | — |
| A13 Lunch and decision | pass | approved | approved |
| A14 Late change | wrong | approved_with_changes | approved_with_changes |
| A15 Missing direction | wrong | unclear | changes_requested |

## Failures

- Flash-Lite, single pass (run 1), **Vague only** — wrong. Expected unclear, got changes_requested. Vague only verdict
- Flash-Lite, single pass (run 1), **Hinglish** — wrong. Expected changes_requested, got changes_requested. Hinglish unexpected items
- Flash-Lite, single pass (run 1), **Exact values** — wrong. Expected changes_requested, got changes_requested. Exact values missed or reworded ₹1,299.*00:07
- Flash-Lite, single pass (run 1), **Negation** — wrong. Expected changes_requested, got changes_requested. Negation unexpected items
- Flash-Lite, single pass (run 1), **Explicit and emoji** — wrong. Expected approved, got approved. Explicit and emoji informal
- Flash-Lite, single pass (run 1), **Go ahead** — wrong. Expected approved, got approved. Go ahead informal
- Flash-Lite, single pass (run 1), **Not yet** — wrong. Expected unclear, got none. Not yet verdict
- Flash-Lite, single pass (run 1), **Quoted question** — wrong. Expected unclear, got none. Quoted question verdict
- Flash-Lite, single pass (run 1), **A01 Version approval** — wrong. Expected approved, got approved. A01 Version approval components
- Flash-Lite, single pass (run 1), **A06 Older version only** — wrong. Expected approved, got approved_with_changes. A06 Older version only verdict
- Flash-Lite, single pass (run 1), **A08 Campaign cancelled** — wrong. Expected unclear, got unclear. A08 Campaign cancelled missed or reworded cancel|do not|don't|stop|hold
- Flash-Lite, single pass (run 1), **A12 Repeated mail** — invalid. Expected changes_requested, got no accepted verdict. Gemini used a quote that isn’t in the original message. Generate again and check the quotes before approving.
- Flash-Lite, single pass (run 1), **A14 Late change** — wrong. Expected approved_with_changes, got approved_with_changes. A14 Late change components
- Flash-Lite, single pass (run 1), **A15 Missing direction** — wrong. Expected unclear, got changes_requested. A15 Missing direction verdict

Validated responses and request timings are in [repair.jsonl](repair.jsonl). Rebuild the report with `npx tsx tests/report.ts`.
