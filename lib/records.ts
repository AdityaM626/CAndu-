import type { Brief, Draft } from "./demo";

export type RecordInput = Omit<Brief, "verdict"> &
  Partial<import("./creative").Creative> & {
    decision: Brief["verdict"];
    label: string;
    caption: string;
    client_name: string;
    reply: string;
    source: "paste" | "gmail" | "whatsapp_export";
    message_time: string;
    model: string;
    prompt_version: string;
    replaces_id: string | null;
  };
export type ApprovalRecord = RecordInput & {
  id: string;
  recorded_at: string;
  content_sha256: string;
};

export function generation(res: Response) {
  return {
    model: res.headers.get("X-Brief-Model") || "unknown",
    prompt_version: res.headers.get("X-Brief-Prompt") || "unknown",
  };
}

export function snapshot(d: Draft): RecordInput {
  if (d.brief?.evidence_review?.length)
    throw Error("Resolve unverified evidence before recording a decision.");
  const {
    verdict,
    approvals,
    edit_tasks,
    schedule_notes,
    clarifying_questions,
  } = d.brief!;
  const source =
    d.imported?.source === "WhatsApp export"
      ? "whatsapp_export"
      : d.mail || d.imported?.source === "Gmail"
        ? "gmail"
        : "paste";
  return {
    label: d.asset,
    ...d.creative,
    caption: d.caption ?? "",
    client_name: d.clientName ?? d.imported?.client ?? d.mail?.name ?? "",
    reply: d.feedback,
    source,
    message_time: d.imported?.time ?? "",
    decision: verdict,
    approvals,
    edit_tasks,
    schedule_notes,
    clarifying_questions,
    model: d.live ? (d.generation?.model ?? "unknown") : "mock",
    prompt_version: d.live
      ? (d.generation?.prompt_version ?? "unknown")
      : "mock",
    replaces_id: d.replacesId ?? null,
  };
}

export function correction(r: ApprovalRecord): Draft {
  const { approvals, edit_tasks, schedule_notes, clarifying_questions } = r;
  return {
    asset: r.label,
    creative: r.creative_sha256
      ? {
          creative_sha256: r.creative_sha256,
          creative_file_name: r.creative_file_name!,
          creative_size_bytes: r.creative_size_bytes!,
        }
      : undefined,
    caption: r.caption,
    clientName: r.client_name,
    feedback: r.reply,
    live: r.model !== "mock",
    generation: { model: r.model, prompt_version: r.prompt_version },
    done: [],
    replacesId: r.id,
    imported:
      r.source === "paste"
        ? undefined
        : {
            source: r.source === "gmail" ? "Gmail" : "WhatsApp export",
            client: r.client_name,
            time: r.message_time,
          },
    brief: {
      verdict: r.decision,
      approvals,
      edit_tasks,
      schedule_notes,
      clarifying_questions,
    },
  };
}

export const sources = {
  paste: "Pasted text",
  gmail: "Gmail",
  whatsapp_export: "WhatsApp export",
};
export function messageTime(r: RecordInput) {
  return r.message_time
    ? "message time " +
        r.message_time +
        (r.source === "whatsapp_export"
          ? " (as shown in the WhatsApp export)"
          : " (as shown in Gmail)")
    : "time of message not captured";
}
export function evidence(r: RecordInput) {
  return [
    ...r.approvals,
    ...r.edit_tasks,
    ...r.schedule_notes,
    ...r.clarifying_questions,
  ].map((x) => x.source_quote);
}

export function csv(rows: ApprovalRecord[]) {
  const fields = [
    "id",
    "label",
    "client_name",
    "decision",
    "message_time",
    "recorded_at",
    "source",
    "caption",
    "reply",
    "content_sha256",
    "creative_file_name",
    "creative_size_bytes",
    "creative_sha256",
    "model",
    "prompt_version",
    "replaces_id",
    "approvals",
    "edit_tasks",
    "schedule_notes",
    "clarifying_questions",
  ] as const;
  function cell(value: unknown) {
    const text = Array.isArray(value)
      ? JSON.stringify(value)
      : String(value ?? "");
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return [
    fields.join(","),
    ...rows.map((r) =>
      fields
        .map((f) =>
          cell(
            f === "recorded_at" ? new Date(r.recorded_at).toISOString() : r[f],
          ),
        )
        .join(","),
    ),
  ].join("\r\n");
}
