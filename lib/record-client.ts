import type { ApprovalRecord, RecordInput } from "./records";

export const unavailable =
  "Approval records are unavailable right now. Your editor still works. Try again later.";
function workspace() {
  const key = "revision-brief.workspace.v1";
  let id = localStorage.getItem(key);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem(key, id);
  }
  return id;
}
export async function records(input?: RecordInput): Promise<ApprovalRecord[]> {
  const rows: ApprovalRecord[] = [];
  // Bound each response even if every saved reply and quote is long.
  do {
    let res: Response;
    try {
      res = await fetch("/api/records", {
        method: input ? "POST" : "GET",
        cache: "no-store",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-Record-Offset": String(rows.length),
          Authorization: "Bearer " + workspace(),
        },
        body: input ? JSON.stringify({ ...input, reviewed: true }) : undefined,
      });
    } catch {
      throw Error(unavailable);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data))
      throw Error(data?.error || unavailable);
    rows.push(...data);
    if (input || data.length < 20) break;
  } while (rows.length < 250);
  return [...new Map(rows.map((r) => [r.id, r])).values()];
}
