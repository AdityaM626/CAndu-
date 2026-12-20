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
      ["Kabir", "14/05/26, 09:02"],
      ["Tara", "14/05/26, 09:05"],
      ["Kabir", "14/05/26, 14:10"],
      ["Tara", "14/05/26, 2:14 PM"],
      ["Tara", "14/05/26, 2:15 PM"],
      ["Kabir", "14/05/26, 14:18"],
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

import { macChat } from "./mac-chat";

test("Mac archive keeps raw dates, direction-marked captions and line breaks", async () => {
  const rows = parseChat(
    await readExport(zip({ "chat.txt": macChat, "cover.jpg": "ignore" })),
  );
  assert.deepEqual(
    rows.map((m) => m.sender),
    ["Kabir", "Tara", "Kabir", "Tara", "Tara", "Kabir"],
  );
  assert.equal(rows[0].time, "14/05/26, 9:02:00\u202fAM");
  assert.equal(rows[3].text, "The cover artwork is approved.");
  assert.equal(
    rows[4].text,
    "Please trim the caption.\nKeep the café name in the first line.",
  );
  assert.equal(rows[5].time, "14/05/26, 2:18:00\u202fPM");
  assert.equal(
    parseChat(macChat.replace("The cover artwork is approved. ", "")).length,
    6,
  );
});
test("mixed or broken exports fail instead of returning partial messages", () => {
  for (const tail of [
    "[14/05/26, broken] Tara: Text",
    "14/05/26, 12:05 - Tara: Other format",
    "[14/05/26, 2:20:00 PM] Missing sender",
    "[14/05/26, 2:20:00 PM] Studio: \u200eUnknown event",
  ]) {
    assert.throws(() => parseChat(macChat + "\n" + tail), /Line 13/);
  }
});

import { fingerprint, maxCreative } from "../lib/creative";
import { mediaFiles, suggested, sampleImage } from "../lib/whatsapp";
test("SHA-256 known bytes and file limit", async () => {
  assert.equal(
    (await fingerprint(new File(["abc"], "a.txt"))).creative_sha256,
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  await assert.rejects(
    fingerprint({ size: maxCreative + 1 } as File),
    /25 MiB/,
  );
});
test("select latest non-client attachment strictly before first reply and flag missing media", async () => {
  const rows = parseChat(macChat);
  assert.equal(suggested(rows, "Tara", new Set([4, 3])), 2);
  assert.equal(suggested(rows, "Tara", new Set([4])), 2);
  assert.equal(suggested(rows, "Tara", new Set([1])), -1);
  const files = await mediaFiles(zip({ "_chat.txt": macChat }), rows);
  assert.equal(rows[2].attachment, sampleImage().name);
  assert.equal(files.has(rows[2].attachment!), false);
  assert.equal(
    parseChat(macChat.replace("The cover artwork is approved. ", ""))[3]
      .attachment,
    "cover.jpg",
  );
});
