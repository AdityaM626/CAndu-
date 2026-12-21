# Development evaluation

On 21 December 2026 we ran 50 synthetic messages through gemini-3.1-flash-lite with PROMPT_VERSION 2.1.0. These were invented examples, not real client messages. We adjusted the model instructions while looking at these cases, so these scores measure development progress and do not provide an independent test.

**Correct decisions: 46 of 50**

**False approvals: 0 of 31 non-approval cases**

“All checks passed” is lower than “Correct decisions” because it also requires the right evidence quote, task wording, schedule note and informal flag for each case.

| Measure | Flash-Lite, single pass |
| --- | ---: |
| Model | gemini-3.1-flash-lite |
| Prompt | 2.1.0 |
| All checks passed | 40/50 (80.0%) |
| Verdict accuracy, valid answers | 46/50 (92.0%) |
| Correct decisions, all cases | 46/50 (92.0%) |
| Approval precision | 100.0% |
| Approval recall | 100.0% |
| Approval F1 | 100.0% |
| True positives / false negatives | 19 / 0 |
| False approvals | 0 of 31 non-approval cases |
| Wrong answers | 10 |
| Rejected answers | 0 |
| Provider failures after retry | 0 |
| Provider retries | 1 |
| Cases needing quote repair | 0 |
| Quote-repair calls | 0 |
| Returned briefs with unverified evidence | 0 |
| Cases rejected because no evidence could be verified | 0 |
| Mean time per case | 1713 ms |
| Mean time per generation attempt | 1679 ms |
| Gemini requests including quote repair | 51 |
| Reported total tokens | 47751 |
| Generation attempts with token counts | 50/51 |
| Cases A11-A15 (added after the first tuning round), all checks passed | 2/5 (40.0%) |
| Correct approved | 14/14 (100.0%) |
| Correct approved_with_changes | 5/5 (100.0%) |
| Correct changes_requested | 14/14 (100.0%) |
| Correct unclear | 10/14 (71.4%) |
| Correct none | 3/3 (100.0%) |

A false approval means the app said “approved” or “approved with changes” when the expected decision was neither. Precision measures how often an approval was warranted. Recall measures how often the app caught a warranted approval. F1 combines both. These three measures use returned answers. The headline decision count includes all 50 cases.

Mean time per case adds the time spent on all attempts for each message, including quote repair, and excludes pauses between requests.

## Per-case results

A pass means every check succeeded. A wrong answer can have the correct decision but fail another check. A dash means no decision was returned.

| Case | Outcome | Expected | Returned |
| --- | --- | --- | --- |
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
| Hedge | pass | unclear | unclear |
| Check first | pass | unclear | unclear |
| Not yet | pass | unclear | unclear |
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
| A06 Older version only | pass | approved | approved |
| A07 Publication deadline | pass | unclear | unclear |
| A08 Campaign cancelled | wrong | unclear | changes_requested |
| A09 Three deliverables | pass | changes_requested | changes_requested |
| A10 Hinglish edits | pass | changes_requested | changes_requested |
| A11 Missing evidence | pass | unclear | unclear |
| A12 Repeated mail | wrong | changes_requested | changes_requested |
| A13 Lunch and decision | pass | approved | approved |
| A14 Late change | wrong | approved_with_changes | approved_with_changes |
| A15 Missing direction | wrong | unclear | changes_requested |

## Cases that missed a check

All four missed decisions needed clarification. The app treated three as requests for changes and found no action in the fourth. Six more cases had the right decision but missed another check. One temporary Gemini error cleared on retry. No case triggered quote repair, so this run cannot tell us how well repair works.

- **Vague only** — Vague only verdict
- **Hinglish** — Hinglish unexpected items
- **Exact values** — Exact values missed or reworded Mira.*12 May
- **Explicit and emoji** — Explicit and emoji informal
- **Quoted question** — Quoted question verdict
- **A01 Version approval** — A01 Version approval components
- **A08 Campaign cancelled** — A08 Campaign cancelled verdict
- **A12 Repeated mail** — A12 Repeated mail conflict flag
- **A14 Late change** — A14 Late change components
- **A15 Missing direction** — A15 Missing direction verdict

[Raw evaluation log](prompt-2.1.0.jsonl) · [Gemini call counts and statuses](prompt-2.1.0-calls.jsonl) (case numbers follow the table order).

## Earlier runs

- [Prompt 2.0.8](prompt-2.0.8.md)
- [Previous evaluation](clean-prompt.md)
