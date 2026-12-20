import test from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../app/api/records/route";
import { snapshot, correction, csv, type ApprovalRecord } from "../lib/records";
import { contentHash, prepare, sha256 } from "../lib/record-server";
import { demo, example } from "../lib/demo";

const original = {
  ...snapshot({
    live: false,
    asset: "V1",
    caption: "Hello",
    clientName: "Rina",
    feedback: example,
    brief: demo,
    done: [],
  }),
  reviewed: true,
};
const a = "a".repeat(64),
  b = "b".repeat(64);

test("snapshot hash uses the exact label and caption with unambiguous boundaries", () => {
  assert.equal(
    contentHash("V1", "Hello"),
    "cfb30309dbf3e9a76f541020f8a68a44914bfa233368e39a678ea3f57b9c7a66",
  );
  assert.notEqual(contentHash("a", "bc"), contentHash("ab", "c"));
  assert.equal(
    prepare(sha256(a), original)?.content_sha256,
    contentHash("V1", "Hello"),
  );
});
test("validation requires review, real decisions, exact evidence and bounded text", () => {
  for (const patch of [
    { reviewed: false },
    { decision: "none" },
    { decision: "approved" },
    { message_time: "yesterday" },
    { caption: "x".repeat(5001) },
    { reply: "x".repeat(5001) },
    { client_name: "x".repeat(201) },
    { label: "x".repeat(101) },
    { reply: "wrong quote" },
    { workspace_id: a },
    { recorded_at: "injected" },
    { creative_sha256: "injected" },
  ]) {
    assert.equal(prepare(sha256(a), { ...original, ...patch }), null);
  }
});
test("the Supabase boundary scopes every request, preserves originals and rejects cross-workspace corrections", async (t) => {
  process.env.SUPABASE_URL = "https://db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake";
  const stored: (ApprovalRecord & { workspace_id: string })[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert(!url.includes(a) && !url.includes(sha256(a)));
    const body = JSON.parse(String(init.body));
    assert.equal(init.method, "POST");
    if (url.includes("/rpc/read_approval_records?"))
      return Response.json(
        stored.filter((r) => r.workspace_id === body.p_workspace),
      );
    if (
      body.replaces_id &&
      !stored.some(
        (r) =>
          r.id === body.replaces_id && r.workspace_id === body.workspace_id,
      )
    )
      return Response.json({ code: "23503" }, { status: 409 });
    const row = {
      ...body,
      id: crypto.randomUUID(),
      recorded_at: new Date().toISOString(),
    };
    stored.unshift(row);
    return Response.json([row]);
  });
  function request(key: string, data?: unknown) {
    return new Request("http://localhost/api/records", {
      method: data ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  }
  assert.equal((await GET(request("missing"))).status, 401);
  const res = await POST(request(a, original));
  assert.equal(res.status, 201);
  const [first] = await res.json();
  assert(!("workspace_id" in first));
  assert.equal(stored[0].workspace_id, sha256(a));
  assert.deepEqual(await (await GET(request(b))).json(), []);
  const next = {
    ...snapshot(correction(first)),
    reviewed: true,
    caption: "Revised",
  };
  assert.equal((await POST(request(b, next))).status, 409);
  assert.equal((await POST(request(a, next))).status, 201);
  const list = await (await GET(request(a))).json();
  assert.equal(list.length, 2);
  assert.equal(list[0].replaces_id, first.id);
  assert.deepEqual(list[1], first);
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal((await POST(request(a, original))).status, 503);
});
test("CSV preserves dates, quotes, commas and neutralises formula cells", () => {
  const row = {
    ...original,
    id: crypto.randomUUID(),
    source: "whatsapp_export" as const,
    message_time: "02/01/26, 1:23 PM",
    label: 'V1, "green"',
    client_name: "=danger",
    recorded_at: "2026-01-02T14:00:00+05:30",
    content_sha256: "hash",
  };
  const result = csv([row]);
  assert.equal(result.split("\r\n").length, 2);
  assert.match(
    result,
    /^id,label,client_name,decision,message_time,recorded_at,source,/,
  );
  assert(result.includes('"V1, ""green"""'));
  assert(result.includes("'=danger"));
  assert(result.includes('"02/01/26, 1:23 PM","2026-01-02T08:30:00.000Z"'));
  assert(!result.includes("workspace_id"));
});

test("Gmail dates are taken verbatim from the source, never inferred from delivery", async () => {
  const { gmailTime } = await import("../lib/gmail");
  const msg = { id: "1", internalDate: "12345", payload: { headers: [] } };
  assert.equal(gmailTime(msg), undefined);
  const time = "Tue, 22 Dec 2026 19:00:10 +0530";
  assert.equal(
    gmailTime({
      ...msg,
      payload: { headers: [{ name: "Date", value: time }] },
    }),
    time,
  );
});
test("write cap allows ten attempts per window and resets after a minute", async () => {
  const { retrySeconds } = await import("../lib/rate-limit");
  for (let i = 0; i < 10; i++)
    assert.equal(retrySeconds("test-record-cap", 1, 10), 0);
  assert.equal(retrySeconds("test-record-cap", 2, 10), 60);
  assert.equal(retrySeconds("test-record-cap", 60001, 10), 0);
});
test("record requires complete creative metadata and exports it", () => {
  const meta = {
    creative_file_name: "cover.png",
    creative_size_bytes: 42,
    creative_sha256: a,
  };
  assert.equal(prepare(b, { ...original, creative_sha256: a }), null);
  assert.equal(
    prepare(b, { ...original, ...meta, creative_size_bytes: 26 * 1024 * 1024 }),
    null,
  );
  const row = prepare(b, { ...original, ...meta })!;
  assert.equal(row.creative_sha256, a);
  assert.ok(
    csv([
      {
        ...row,
        id: crypto.randomUUID(),
        recorded_at: new Date().toISOString(),
      },
    ]).includes('"cover.png","42","' + a + '"'),
  );
});
