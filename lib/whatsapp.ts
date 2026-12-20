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

// Invented fixture only. The marker prevents treating an unknown export as this format.
const marker = "Revision Brief | Invented chat";
export const sampleChat = `${marker}
14/05/26, 09:00 | system | Messages are encrypted
14/05/26, 09:01 | system | Kabir added Tara
14/05/26, 09:02 | Kabir | Sharing the café launch reel, version three.
14/05/26, 09:03 | Kabir | <media omitted>
14/05/26, 09:05 | Tara | Thanks! I’ll watch it after lunch.
14/05/26, 14:10 | Kabir | How does the new cover look? <attached: cover.png>
14/05/26, 2:14 PM | Tara | The cover artwork is approved.
14/05/26, 2:15 PM | Tara | Please trim the caption.
Keep the café name in the first line.
14/05/26, 14:18 | Kabir | I’ll send the updated copy today.`;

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
const invented: Format = {
  matches: (first) => first === marker,
  classify(line) {
    if (line === marker) return { kind: "skip" };
    if (!line.includes(" | ")) return { kind: "continuation", text: line };
    const parts =
      /^(\d{2}\/\d{2}\/\d{2}, (?:(?:[01]\d|2[0-3]):[0-5]\d|(?:0?[1-9]|1[0-2]):[0-5]\d [AP]M)) \| ([^|]+) \| (.*)$/.exec(
        line,
      );
    if (!parts || !parts[2].trim()) throw Error("Unreadable sample line");
    const [, time, sender, text] = parts;
    if (sender === "system" || text === "<media omitted>")
      return { kind: "skip" };
    return withAttachment(sender, time, text);
  },
};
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
const formats: Format[] = [invented, mac];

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
  const messages = parseChat(sampleChat);
  const chosen = feedback.split("\n\n");
  if (!chosen.every((text) => messages.some((m) => m.text === text))) return;
  const approved = chosen.includes(messages[3].text);
  const edits = chosen.includes(messages[4].text);
  return {
    verdict: approved
      ? edits
        ? "approved_with_changes"
        : "approved"
      : edits
        ? "changes_requested"
        : "none",
    approvals: approved
      ? [
          {
            component: "creative",
            informal: false,
            source_quote: messages[3].text,
          },
        ]
      : [],
    edit_tasks: edits
      ? messages[4].text.split("\n").map((text) => ({
          component: "caption",
          task: text,
          source_quote: text,
        }))
      : [],
    clarifying_questions: [],
    schedule_notes: [],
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
