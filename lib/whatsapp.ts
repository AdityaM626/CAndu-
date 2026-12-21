export type ChatMessage = {
  sender: string;
  time: string;
  text: string;
  attachment?: string;
};

const maxText = 32 * 1024 * 1024;
const maxArchive = 128 * 1024 * 1024;

export async function readExport(file: File): Promise<string> {
  const archive = /\.zip$/i.test(file.name);
  if (!archive && !/\.txt$/i.test(file.name))
    throw Error("Choose a WhatsApp .txt or .zip export.");
  if (file.size > (archive ? maxArchive : maxText))
    throw Error("This file is too large. Export the chat without media.");
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  if (archive) {
    const { unzipSync } = await import("fflate");
    let found = false;
    const files = unzipSync(bytes, {
      filter(entry) {
        if (
          !/\.txt$/i.test(entry.name) ||
          /(^|\/)(__MACOSX\/|\._)/.test(entry.name)
        )
          return false;
        if (found || entry.originalSize > maxText)
          throw Error("Choose the chat .txt directly.");
        found = true;
        return true;
      },
    });
    if (!found) throw Error("No chat text found.");
    bytes = Object.values(files)[0];
  }
  if (!bytes?.length || bytes.length > maxText)
    throw Error("No readable chat text.");
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function selectedFeedback(
  messages: ChatMessage[],
  client: string,
  selected: ReadonlySet<number>,
) {
  return messages
    .filter((m, i) => client && m.sender === client && selected.has(i))
    .map((m) => m.text)
    .join("\n\n");
}

// Invented Lumeya Skincare conversation, using the Mac export format.
export const sampleChat = `[04/12/26, 5:05:12 PM] Neha (studio): Hi Priya, winter range carousel is ready, 5 slides. Caption: Winter skin, sorted. Meet the new Lumeya Barrier range, from ₹549. Link in bio.
\u200e[04/12/26, 5:05:44 PM] Neha (studio): \u200e<attached: cover.png>
[05/12/26, 9:48:30 AM] Priya Lumeya: Dekh liya. Slide 3 pe price ₹549 nahi ₹599 hai, wo theek kar do. Baaki sab final hai, post kar do aaj.
[05/12/26, 10:02:11 AM] Neha (studio): Done, slide 3 now says ₹599. Posting at 6 pm today.
[05/12/26, 10:03:40 AM] Priya Lumeya: ok
[05/12/26, 6:01:09 PM] Neha (studio): It's live! Link: instagram.com/p/example
[19/12/26, 12:14:55 PM] Priya Lumeya: Neha ye carousel kisne approve kiya tha? Maine to ye caption approve nahi kiya tha, 'from ₹549' galat hai
[19/12/26, 12:20:31 PM] Neha (studio): Hi Priya, checking our chat from 5 Dec and getting back to you in a few minutes.`;

type ChatLine =
  | { kind: "message"; message: ChatMessage }
  | { kind: "skip" }
  | { kind: "continuation"; text: string };

type Format = {
  matches: (first: string) => boolean;
  classify: (line: string) => ChatLine;
};

function withAttachment(sender: string, time: string, body: string): ChatLine {
  const m = /\s*\u200e?<attached: ([^<>/\\]+)>$/.exec(body);
  const text = m ? body.slice(0, m.index) : body;
  if (text.includes("<attached:")) throw Error("Unreadable attachment");
  return {
    kind: "message",
    message: { time, sender, text, ...(m ? { attachment: m[1] } : {}) },
  };
}
export function suggested(
  rows: ChatMessage[],
  client: string,
  selected: Set<number>,
) {
  const first = rows.findIndex(
    (m, i) => m.sender === client && selected.has(i),
  );
  return rows.findLastIndex(
    (m, i) => i < first && m.sender !== client && !!m.attachment,
  );
}
// The timestamp is a display string. Keep the original spacing, including U+202F.
const macHeader =
  /^\u200e?\[((?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])\/\d{2}, (?:0?[1-9]|1[0-2]):[0-5]\d:[0-5]\d[ \u202f][AP]M)\] ([^:\r\n]+): (.*)$/;
const mac: Format = {
  matches: (first) => macHeader.test(first),
  classify(line) {
    const parts = macHeader.exec(line);
    if (!parts) return { kind: "continuation", text: line };
    const [, time, sender, body] = parts;
    if (!sender.trim()) throw Error("Missing sender");
    const text = body.replace(/\s*\u200e?<attached: [^<>]+>$/, "");
    if (
      /^\u200e(?:Messages and calls are end-to-end encrypted\.|.+ (?:created group |added |changed the group (?:name|description)))/.test(
        body,
      )
    )
      return { kind: "skip" };
    if (body.includes("<attached: ")) return withAttachment(sender, time, body);
    if (
      /^\u200e?(?:<media omitted>|(?:image|video|audio|sticker|media) omitted)$/i.test(
        text,
      )
    )
      return { kind: "skip" };
    if (text.startsWith("\u200e") || text.includes("<attached:"))
      throw Error("Unknown WhatsApp event or attachment");
    return { kind: "message", message: { sender, time, text } };
  },
};
const formats: Format[] = [mac];

// Plain lines can continue a message. A second header format must never be folded into it.
const headerLike =
  /^[\s\u200e\u200f]*(?:\[|\d{1,4}[./-]\d{1,2}[./-]\d{1,4}.*\d:\d|<attached:)/;

export function parseChat(text: string): ChatMessage[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const format = formats.find((f) => f.matches(lines[0]));
  if (!format) return [];
  const messages: ChatMessage[] = [];
  let current: ChatMessage | undefined;
  for (const [index, line] of lines.entries()) {
    try {
      const entry = format.classify(line);
      if (entry.kind === "continuation") {
        if (headerLike.test(line) || (!current && line.trim()))
          throw Error("Unrecognised message boundary");
        if (current) current.text += "\n" + entry.text;
      } else {
        current = entry.kind === "message" ? entry.message : undefined;
        if (current) {
          if (!current.attachment && !current.text.trim())
            throw Error("Empty message");
          messages.push(current);
        }
      }
    } catch (error) {
      throw Error(
        "Line " +
          (index + 1) +
          ": " +
          (error instanceof Error ? error.message : "Invalid chat"),
      );
    }
  }
  return messages.map((m) => ({ ...m, text: m.text.trimEnd() }));
}

// Local responses for the invented conversation only.
export function sampleBrief(
  feedback: string,
): import("./demo").Brief | undefined {
  if (feedback !== parseChat(sampleChat)[2].text) return;
  return {
    verdict: "approved_with_changes",
    approvals: [
      {
        component: "whole_post",
        informal: false,
        source_quote: "Baaki sab final hai, post kar do aaj.",
      },
    ],
    edit_tasks: [
      {
        component: "creative",
        task: "Correct the price on slide 3 from ₹549 to ₹599.",
        source_quote: "Slide 3 pe price ₹549 nahi ₹599 hai, wo theek kar do.",
      },
    ],
    schedule_notes: [
      { note: "Publish today.", source_quote: "post kar do aaj." },
    ],
    clarifying_questions: [],
  };
}
export function sampleImage() {
  return new File(
    [
      Uint8Array.from(
        atob(
          "iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAABOklEQVR4nO3Vyw3CQAxF0ZRDC5QTeqIcRBcUQROAhAgRmiTzeR476Ep38ZbW2Xh43G+00uB+QfAAAggggAAKHEAAAQTQp8spEUCLNF2YwgNt0hgzxQYq0rExCgxUoWNgFBWoWkdtFBKoUUdqBNDugCQ6OiOA9gUk1BEZAQQQQADtH+g8Xt8BtEgz72+AjoexHihJI2AKoPNymaoB2qRpYvIDmrt8gaYlp6ln6quTdEkArUtV09QwdQFad1kD+pGS0BQzmelkumQBTcmNspikOqUuZUB2UnojkUslkJGUzEjn0gpkIdXEpHaRAcmliplsXPRAWqmcT2fqYggklHJ06QGkknJx6QrUIuXl4gOUL+Xu4gy0JOXOEQ4ofgABBBBAAAUOIIAAAgigwAEEEEAAARQ4gAACCCCAAvcEWhfG1ziBKPwAAAAASUVORK5CYII=",
        ),
        (c) => c.charCodeAt(0),
      ),
    ],
    "cover.png",
    { type: "image/png" },
  );
}
export async function mediaFiles(file: File, rows: ChatMessage[]) {
  const result = new Map<string, File | string>();
  if (!/\.zip$/i.test(file.name)) return result;
  const { unzipSync } = await import("fflate");
  const { maxCreative } = await import("./creative");
  const names = new Set(rows.map((m) => m.attachment).filter(Boolean));
  const seen = new Set<string>();
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(e) {
      const name = e.name.split("/").pop()!;
      if (!names.has(name) || e.name.includes("__MACOSX/")) return false;
      if (seen.has(name)) throw Error("Ambiguous attachment");
      seen.add(name);
      if (e.originalSize > maxCreative) {
        result.set(name, "Above 25 MiB. Choose a smaller file or None.");
        return false;
      }
      total += e.originalSize;
      if (total > maxArchive) throw Error("Too much media");
      return true;
    },
  });
  for (const [path, data] of Object.entries(files)) {
    const name = path.split("/").pop()!;
    result.set(name, new File([new Uint8Array(data)], name));
  }
  return result;
}
