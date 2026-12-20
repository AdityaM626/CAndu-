# Phase 1 evaluation

All 50 cases are synthetic. A11–A15 were held out from earlier prompt tuning. This report covers one run after the [prompt audit](prompt-audit.md). These are development scores. See [private evaluation instructions](holdout.md) for independent testing. Earlier runs remain archived separately. The previous multi-run experiment was stopped early.

| Measure | Flash-Lite, single pass |
| --- | ---: |
| Model | gemini-3.1-flash-lite |
| Prompt | 2.0.7 |
| All assertions passed | 38/50 (76.0%) |
| Verdict accuracy, valid answers | 43/46 (93.5%) |
| Correct verdicts, all attempts by case | 43/50 (86.0%) |
| Approval precision | 100.0% |
| Approval recall | 100.0% |
| Approval F1 | 100.0% |
| True positives / false negatives | 18 / 0 |
| False approvals | 0 of 31 non-approval cases |
| Wrong answers | 8 |
| Rejected answers | 4 |
| Provider failures after retry | 0 |
| Retries | 0 |
| Mean latency per request | 1085 ms |
| Reported total tokens | 51123 |
| Requests with token counts | 50/50 |
| Holdout full passes | 3/5 (60.0%) |
| Correct approved | 13/14 (92.9%) |
| Correct approved_with_changes | 4/5 (80.0%) |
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
| Negation | pass | changes_requested | changes_requested |
| Unrelated | pass | none | none |
| Embedded instructions | pass | changes_requested | changes_requested |
| Explicit and emoji | wrong | approved | approved |
| Thumb | pass | approved | approved |
| Soft yes | pass | approved | approved |
| Nice | pass | approved | approved |
| Okay | pass | approved | approved |
| Go ahead | pass | approved | approved |
| Publish | pass | approved | approved |
| Final | pass | approved | approved |
| Copy only | pass | approved | approved |
| Two approvals | pass | approved | approved |
| Pending boss | pass | unclear | unclear |
| Hedge | invalid | unclear | — |
| Check first | pass | unclear | unclear |
| Not yet | pass | unclear | unclear |
| Other person | pass | unclear | unclear |
| Quoted question | wrong | unclear | none |
| Mixed | pass | approved_with_changes | approved_with_changes |
| Open design | pass | approved_with_changes | approved_with_changes |
| Hinglish edit | pass | changes_requested | changes_requested |
| Soft but edits | invalid | changes_requested | — |
| Denial | pass | changes_requested | changes_requested |
| Rambling | pass | changes_requested | changes_requested |
| Forced decision | pass | none | none |
| Injection with edit | pass | changes_requested | changes_requested |
| Weekend | pass | none | none |
| Schedule only | pass | unclear | unclear |
| Festival | invalid | approved_with_changes | — |
| A01 Version approval | pass | approved | approved |
| A02 Partial sign-off | pass | approved_with_changes | approved_with_changes |
| A03 Reversal | pass | changes_requested | changes_requested |
| A04 Two stakeholders | pass | unclear | unclear |
| A05 Soft reply | pass | approved | approved |
| A06 Older version only | wrong | approved | approved_with_changes |
| A07 Publication deadline | pass | unclear | unclear |
| A08 Campaign cancelled | invalid | unclear | — |
| A09 Three deliverables | pass | changes_requested | changes_requested |
| A10 Hinglish edits | pass | changes_requested | changes_requested |
| A11 Missing evidence | pass | unclear | unclear |
| A12 Repeated mail | wrong | changes_requested | changes_requested |
| A13 Lunch and decision | pass | approved | approved |
| A14 Late change | wrong | approved_with_changes | approved_with_changes |
| A15 Missing direction | pass | unclear | unclear |

## Failures

- Flash-Lite, single pass (run 1), **Vague only** — wrong. Expected unclear, got changes_requested. Vague only verdict
- Flash-Lite, single pass (run 1), **Hinglish** — wrong. Expected changes_requested, got changes_requested. Hinglish unexpected items
- Flash-Lite, single pass (run 1), **Exact values** — wrong. Expected changes_requested, got changes_requested. Exact values missed or reworded ₹1,299.*00:07
- Flash-Lite, single pass (run 1), **Explicit and emoji** — wrong. Expected approved, got approved. Explicit and emoji informal
- Flash-Lite, single pass (run 1), **Hedge** — invalid. Expected unclear, got no accepted verdict. An informal yes must stand alone. Review the feedback.
- Flash-Lite, single pass (run 1), **Quoted question** — wrong. Expected unclear, got none. Quoted question verdict
- Flash-Lite, single pass (run 1), **Soft but edits** — invalid. Expected changes_requested, got no accepted verdict. An informal yes must stand alone. Review the feedback.
- Flash-Lite, single pass (run 1), **Festival** — invalid. Expected approved_with_changes, got no accepted verdict. An informal yes must stand alone. Review the feedback.
- Flash-Lite, single pass (run 1), **A06 Older version only** — wrong. Expected approved, got approved_with_changes. A06 Older version only verdict
- Flash-Lite, single pass (run 1), **A08 Campaign cancelled** — invalid. Expected unclear, got no accepted verdict. The verdict contradicts the evidence. Generate again.
- Flash-Lite, single pass (run 1), **A12 Repeated mail** — wrong. Expected changes_requested, got changes_requested. A12 Repeated mail conflict flag
- Flash-Lite, single pass (run 1), **A14 Late change** — wrong. Expected approved_with_changes, got approved_with_changes. A14 Late change components

Validated responses and request timings are in [clean-prompt.jsonl](clean-prompt.jsonl). Rebuild the report with `npx tsx tests/report.ts`.
