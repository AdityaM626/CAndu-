import type { Brief } from "./demo";

export const components = [
  "creative",
  "caption",
  "schedule",
  "whole_post",
] as const;
export const verdicts = [
  "approved",
  "approved_with_changes",
  "changes_requested",
  "unclear",
  "none",
] as const;
export type Component = (typeof components)[number];
export type Verdict = (typeof verdicts)[number];
export const titles: Record<Verdict, string> = {
  approved: "Approved",
  approved_with_changes: "Approved with changes",
  changes_requested: "Changes requested",
  unclear: "Unclear",
  none: "Unrelated message",
};

// With both edits and questions, prefer the actionable changes.
export function deriveVerdict(b: Omit<Brief, "verdict">): Verdict {
  if (b.approvals.length)
    return b.edit_tasks.length || b.clarifying_questions.length
      ? "approved_with_changes"
      : "approved";
  if (b.edit_tasks.length) return "changes_requested";
  if (b.clarifying_questions.length || b.schedule_notes.length)
    return "unclear";
  return "none";
}

export function consistent(b: Brief) {
  if (b.evidence_review?.length) return false;
  const approvals = b.approvals.length;
  const tasks = b.edit_tasks.length;
  const questions = b.clarifying_questions.length;
  switch (b.verdict) {
    case "approved":
      return approvals > 0 && tasks === 0 && questions === 0;
    case "approved_with_changes":
      return approvals > 0 && tasks + questions > 0;
    case "changes_requested":
      return approvals === 0 && tasks > 0;
    case "unclear":
      return approvals === 0 && questions > 0;
    case "none":
      return approvals + tasks + questions + b.schedule_notes.length === 0;
  }
}

export function componentName(component: Component) {
  return {
    creative: "the video or design",
    caption: "the caption",
    whole_post: "the whole post",
    schedule: "schedule",
  }[component];
}

export function summary(b: Brief) {
  if (b.evidence_review?.length)
    return "Check the original message and regenerate before confirming a decision.";
  if (b.verdict === "none") return "No content decision in this message.";
  const open = new Set<Component>();
  for (const task of b.edit_tasks) open.add(task.component);
  for (const question of b.clarifying_questions) open.add(question.component);
  open.delete("schedule");
  const approved = new Set(b.approvals.map((a) => a.component));
  approved.delete("schedule");
  const whole = approved.has("whole_post");
  const clear = components.filter(
    (c) => approved.has(c) && !open.has(c) && !open.has("whole_post"),
  );
  const pending = components.filter(
    (c) =>
      open.has(c) ||
      (!whole &&
        clear.length > 0 &&
        (c === "creative" || c === "caption") &&
        !clear.includes(c)),
  );
  const confirmed = whole
    ? open.size || b.schedule_notes.length
      ? "Approved apart from the open items below."
      : "Approved: the whole post."
    : clear.length
      ? "Approved: " + clear.map(componentName).join(", ") + "."
      : "No approval confirmed.";
  return (
    confirmed +
    (pending.length
      ? " Still to resolve: " + pending.map(componentName).join(", ") + "."
      : "")
  );
}

export function informalNotice(b: Brief) {
  const evidence = b.approvals
    .filter((a) => a.informal)
    .map((a) => "“" + a.source_quote + "”");
  if (!evidence.length) return "";
  return (
    "Informal approval based only on " +
    evidence.join(", ") +
    ". Consider sending a confirmation."
  );
}
