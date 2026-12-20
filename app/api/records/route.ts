import { prepare, sha256, store, StoreError } from "../../../lib/record-server";
import { retrySeconds } from "../../../lib/rate-limit";
import { unavailable } from "../../../lib/record-client";

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
async function readBody(req: Request) {
  if (
    !req.body ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return;
  const reader = req.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    raw = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 131072) {
      void reader.cancel();
      return;
    }
    raw += decoder.decode(value, { stream: true });
  }
  return JSON.parse(raw + decoder.decode());
}
async function handle(req: Request) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(
    req.headers.get("authorization") || "",
  );
  if (!match)
    return respond(
      { error: "Workspace unavailable. Enable browser storage and try again." },
      401,
    );
  const workspace = sha256(match[1]);
  const write = req.method === "POST";
  const offset = Number(req.headers.get("X-Record-Offset") ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset >= 250)
    return respond({ error: "Invalid page." }, 400);
  const ip = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") || "unknown"
    : "local";
  if (write && retrySeconds("records:" + ip, Date.now(), 10))
    return respond(
      { error: "Too many saves. Wait a minute and try again." },
      429,
    );
  const row = write
    ? prepare(workspace, await readBody(req).catch(() => undefined))
    : null;
  if (write && !row)
    return respond(
      { error: "Review the decision, quotes and field lengths before saving." },
      400,
    );
  try {
    return respond(
      await store(workspace, row ?? undefined, offset),
      write ? 201 : 200,
    );
  } catch (error) {
    if (error instanceof StoreError)
      return respond({ error: error.message }, 409);
    return respond({ error: unavailable }, 503);
  }
}
export const GET = handle;
export const POST = handle;
