import { z } from "zod";
import { limit } from "../../../lib/demo";
import { generate, ProviderError, PROMPT_VERSION } from "../../../lib/gemini";
import { retrySeconds } from "../../../lib/rate-limit";
const input = z.strictObject({ feedback: z.string().max(limit).regex(/\S/) });
export async function POST(req: Request) {
  const client = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") || "unknown"
    : "local";
  const retry = retrySeconds(client);
  if (retry)
    return Response.json(
      { error: "Too many brief requests. Retry in " + retry + " seconds." },
      { status: 429, headers: { "Retry-After": String(retry) } },
    );
  const invalid = () =>
    Response.json(
      { error: "Provide 1–5,000 characters of feedback as JSON." },
      { status: 400 },
    );
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body
  )
    return invalid();
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let raw = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 32000) {
        void reader.cancel();
        return invalid();
      }
      raw += decoder.decode(value, { stream: true });
    }
    const { feedback } = input.parse(JSON.parse(raw + decoder.decode()));
    return Response.json(await generate(feedback), {
      headers: {
        "X-Brief-Model": process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
        "X-Brief-Prompt": PROMPT_VERSION,
      },
    });
  } catch (e) {
    if (e instanceof ProviderError)
      return Response.json({ error: e.message }, { status: e.status });
    return invalid();
  }
}
