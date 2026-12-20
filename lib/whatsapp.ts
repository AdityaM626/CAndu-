export type ChatMessage = { sender: string; time: string; text: string };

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
09:00 | system | Messages are encrypted
09:01 | system | Kabir added Tara
09:02 | Kabir | Sharing the café launch reel, version three.
09:03 | Kabir | <media omitted>
09:05 | Tara | Thanks! I’ll watch it after lunch.
14:10 | Kabir | How does the new cover look?
2:14 PM | Tara | The cover artwork is approved.
2:15 PM | Tara | Please trim the caption.
Keep the café name in the first line.
14:18 | Kabir | I’ll send the updated copy today.`;

type ChatLine =
  | { kind: "message"; message: ChatMessage }
  | { kind: "skip" }
  | { kind: "continuation"; text: string };

type Format = {
  matches: (first: string) => boolean;
  classify: (line: string) => ChatLine;
};

const invented: Format = {
  matches: (first) => first === marker,
  classify(line) {
    if (line === marker) return { kind: "skip" };
    if (!line.includes(" | ")) return { kind: "continuation", text: line };
    const parts =
      /^((?:[01]\d|2[0-3]):[0-5]\d|(?:0?[1-9]|1[0-2]):[0-5]\d [AP]M) \| ([^|]+) \| (.*)$/.exec(
        line,
      );
    if (!parts || !parts[2].trim()) throw Error("Unreadable sample line");
    const [, time, sender, text] = parts;
    if (sender === "system" || text === "<media omitted>")
      return { kind: "skip" };
    return { kind: "message", message: { time, sender, text } };
  },
};
const formats: Format[] = [invented];

export function parseChat(text: string): ChatMessage[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const format = formats.find((f) => f.matches(lines[0]));
  if (!format) return [];
  const messages: ChatMessage[] = [];
  let current: ChatMessage | undefined;
  for (const line of lines) {
    const entry = format.classify(line);
    if (entry.kind === "continuation") {
      if (current) current.text += "\n" + entry.text;
    } else {
      current = entry.kind === "message" ? entry.message : undefined;
      if (current) messages.push(current);
    }
  }
  return messages
    .map((m) => ({ ...m, text: m.text.trimEnd() }))
    .filter((m) => m.text.trim());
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
      ? messages[4].text
          .split("\n")
          .map((text) => ({
            component: "caption",
            task: text,
            source_quote: text,
          }))
      : [],
    clarifying_questions: [],
    schedule_notes: [],
  };
}
