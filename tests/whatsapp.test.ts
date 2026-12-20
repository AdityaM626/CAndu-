import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import {
  readExport,
  selectedFeedback,
  parseChat,
  sampleChat,
} from "../lib/whatsapp";

const text = "नमस्ते 👍\nPlease crop the artwork.";
function zip(entries: Record<string, string>) {
  const bytes = zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([key, value]) => [key, strToU8(value)]),
    ),
  );
  return new File([new Uint8Array(bytes)], "export.zip");
}
test("reads UTF-8 text and only the text entry of an archive", async () => {
  assert.equal(await readExport(new File([text], "chat.txt")), text);
  assert.equal(
    await readExport(
      zip({
        "media.jpg": "ignore",
        "__MACOSX/._chat.txt": "ignore",
        "folder/chat.TXT": text,
      }),
    ),
    text,
  );
});
test("rejects missing, ambiguous, damaged or unsupported exports", async () => {
  for (const file of [
    zip({ "photo.jpg": "content" }),
    zip({ "a.txt": "a", "b.txt": "b" }),
    new File(["bad"], "chat.zip"),
    new File(["bad"], "chat.pdf"),
    new File([], "empty.txt"),
  ])
    await assert.rejects(readExport(file));
});
test("only checked client text survives in conversation order", () => {
  const messages = [
    { sender: "Tara", time: "09:21", text },
    { sender: "Kabir", time: "09:22", text: "Other sender" },
    { sender: "Tara", time: "09:23", text: "Unselected" },
    { sender: "Tara", time: "09:24", text: "Use the blue version." },
  ];
  assert.equal(
    selectedFeedback(messages, "Tara", new Set([3, 1, 0])),
    text + "\n\nUse the blue version.",
  );
  assert.equal(selectedFeedback(messages, "", new Set([0])), "");
});
test("invented chat skips notices and media, preserving senders, multiline replies and raw times", async () => {
  const rows = parseChat(sampleChat);
  assert.deepEqual(
    rows.map((m) => [m.sender, m.time]),
    [
      ["Kabir", "09:02"],
      ["Tara", "09:05"],
      ["Kabir", "14:10"],
      ["Tara", "2:14 PM"],
      ["Tara", "2:15 PM"],
      ["Kabir", "14:18"],
    ],
  );
  assert.equal(
    rows[4].text,
    "Please trim the caption.\nKeep the café name in the first line.",
  );
  const file = zip({
    "chat.txt": "\uFEFF" + sampleChat.replaceAll("\n", "\r\n"),
    "media.jpg": "ignored",
  });
  assert.deepEqual(parseChat(await readExport(file)), rows);
  assert.deepEqual(parseChat("An unknown chat format"), []);
  assert.throws(() => parseChat(sampleChat.replace("09:02", "25:77")));
});
