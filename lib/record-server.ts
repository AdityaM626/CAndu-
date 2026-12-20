import { createHash } from "node:crypto";
import { maxCreative } from "./creative";
import { z } from "zod";
import { schema, PROMPT_VERSION } from "./gemini";
import { consistent, verdicts } from "./verdict";
import { evidence, type ApprovalRecord } from "./records";

export function sha256(input: string) {
  return createHash("sha256").update(input, "utf8").digest("hex");
}
// Encode the pair unambiguously, so ("ab","c") and ("a","bc") never share input.
export function contentHash(label: string, caption: string) {
  return sha256(JSON.stringify([label, caption]));
}

const input = schema
  .extend({
    label: z.string().max(100),
    caption: z.string().max(5000),
    client_name: z.string().max(200),
    source: z.enum(["paste", "gmail", "whatsapp_export"]),
    message_time: z.string().max(256),
    reply: z.string().max(5000).regex(/\S/),
    decision: z.enum(verdicts).exclude(["none"]),
    model: z.string().min(1).max(120),
    prompt_version: z.string().min(1).max(64),
    replaces_id: z.uuid().nullable(),
    creative_file_name: z
      .string()
      .min(1)
      .max(512)
      .regex(/^[^\/\\\r\n]+$/)
      .optional(),
    creative_size_bytes: z
      .number()
      .int()
      .positive()
      .max(maxCreative)
      .optional(),
    creative_sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    reviewed: z.literal(true),
  })
  .refine(
    (r) =>
      [r.creative_file_name, r.creative_size_bytes, r.creative_sha256].filter(
        Boolean,
      ).length %
        3 ===
        0 &&
      (r.source !== "paste" || !r.message_time) &&
      consistent({ ...r, verdict: r.decision }) &&
      evidence(r).every((q) => q.trim() && r.reply.includes(q)) &&
      r.edit_tasks.every((t) => t.task.trim()) &&
      r.schedule_notes.every((n) => n.note.trim()) &&
      r.clarifying_questions.every((q) => q.question.trim()) &&
      !JSON.stringify(r).includes("\\u0000"),
  );

export function prepare(workspace: string, data: unknown) {
  const parsed = input.safeParse(data);
  if (!parsed.success) return null;
  const { reviewed, ...record } = parsed.data;
  return {
    ...record,
    workspace_id: workspace,
    content_sha256: contentHash(record.label, record.caption),
    prompt_version:
      record.prompt_version === "mock" ? PROMPT_VERSION : record.prompt_version,
  };
}

export class StoreError extends Error {}
export async function store(
  workspace: string,
  row?: NonNullable<ReturnType<typeof prepare>>,
  offset = 0,
): Promise<ApprovalRecord[]> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Error();
  const headers = new Headers({
    "Content-Type": "application/json",
    apikey: key,
    Prefer: "return=representation",
  });
  if (!key.startsWith("sb_secret_"))
    headers.set("Authorization", "Bearer " + key);
  const res = await fetch(
    url +
      "/rest/v1/" +
      (row
        ? "approval_records"
        : "rpc/read_approval_records?limit=20&offset=" + offset),
    {
      method: "POST",
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(
        row ? { ...row, workspace_id: workspace } : { p_workspace: workspace },
      ),
    },
  );
  const data = await res.json();
  if (!res.ok) {
    if (data.message === "workspace_limit")
      throw new StoreError(
        "This workspace has reached its limit of 250 records.",
      );
    if (["23503", "23505"].includes(data.code))
      throw new StoreError(
        "This record is unavailable or already replaced. Open the latest record in the log.",
      );
    throw Error();
  }
  if (!Array.isArray(data) || (row && data.length !== 1)) throw Error();
  return data.map(({ workspace_id, ...item }) => {
    if (workspace_id && workspace_id !== workspace) throw Error();
    return item;
  });
}
