"use client";
import { useRef, useState, useEffect } from "react";
import { MessagesSquare } from "lucide-react";
import { limit } from "../lib/demo";
import {
  suggested,
  sampleImage,
  mediaFiles,
  readExport,
  parseChat,
  sampleChat,
  selectedFeedback,
  type ChatMessage,
} from "../lib/whatsapp";

import { Thumbnail, privacy } from "./creative";
import { fingerprint, type Creative } from "../lib/creative";
const pageSize = 100;

export default function WhatsAppImport({
  busy,
  live,
  dirty,
  onImport,
}: {
  busy: boolean;
  live: boolean;
  dirty: boolean;
  onImport: (
    feedback: string,
    client: string,
    time: string,
    creative?: Creative,
    invented?: boolean,
  ) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [client, setClient] = useState("");
  const [selected, setSelected] = useState(new Set<number>());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const senders = Array.from(new Set(messages.map((m) => m.sender)));
  const feedback = selectedFeedback(messages, client, selected);
  const [media, setMedia] = useState(new Map<string, File | string>());
  const [choice, choose] = useState<number>();
  const [issue, warn] = useState("");
  const index = choice ?? suggested(messages, client, selected);
  const entry = media.get(messages[index]?.attachment ?? "");
  const [invented, setInvented] = useState(false);
  function sample() {
    reset();
    setInvented(true);
    chooseClient("Priya Lumeya");
    setMessages(parseChat(sampleChat));
    setMedia(new Map([["cover.png", sampleImage()]]));
  }
  const start = page * pageSize;

  useEffect(() => {
    if (!live && window.location.hash === "#sample-chat") {
      sample();
      dialog.current?.showModal();
    }
  }, [live]);

  function chooseClient(sender: string) {
    setClient(sender);
    choose(undefined);
    warn("");
    setSelected(new Set());
  }
  function reset() {
    request.current++;
    setInvented(false);
    setMessages([]);
    setMedia(new Map());
    chooseClient("");
    setLoading(false);
    setError(false);
    setPage(0);
  }
  async function load(file: File) {
    reset();
    const current = request.current;
    setLoading(true);
    try {
      const text = await readExport(file);
      if (request.current !== current) return;
      const parsed = parseChat(text);
      if (!parsed.length) throw Error();
      const assets = await mediaFiles(file, parsed);
      if (request.current !== current) return;
      setMedia(assets);
      setMessages(parsed);
      setPage(Math.floor((parsed.length - 1) / pageSize));
    } catch {
      if (request.current === current) setError(true);
    } finally {
      if (request.current === current) setLoading(false);
    }
  }

  return (
    <>
      <button
        className="outline dispute"
        disabled={busy}
        onClick={() => {
          sample();
          dialog.current?.showModal();
        }}
      >
        Try the dispute example
      </button>
      <div className="inbox">
        <div className="inboxBar">
          <button
            className="link"
            disabled={busy}
            onClick={() => dialog.current?.showModal()}
          >
            <MessagesSquare /> Import from WhatsApp
          </button>
          <span>
            {live
              ? "Pick client replies from a .txt or .zip export."
              : "Try the invented sample chat on this device."}
          </span>
        </div>
      </div>
      <dialog
        ref={dialog}
        className="gmail chatImport"
        aria-labelledby="chatTitle"
        onClose={reset}
      >
        <div className="row">
          <h2 id="chatTitle">WhatsApp chat export</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {invented && (
          <div className="story">
            <b>Lumeya Skincare · Invented chat</b>
            <p>
              Priya disputes the caption two weeks later. Select her 5 Dec reply
              at 9:48:30 AM to see what she approved.
            </p>
            <button
              className="link"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(sampleImage());
                a.download = "cover.png";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Download sample image for the file check
            </button>
          </div>
        )}
        {!messages.length && (
          <>
            {live && (
              <p>
                Read on this device. Only selected message text goes to Gemini
                when you generate a brief.
              </p>
            )}
            {!live && (
              <button className="outline sampleChat" onClick={() => sample()}>
                Try invented sample chat
              </button>
            )}
            {live && (
              <>
                <p>
                  Tested with an export from WhatsApp on Mac. Exports from
                  Android or iPhone may not read correctly.
                </p>
                <label>
                  Choose a .txt or .zip file
                  <input
                    type="file"
                    accept=".txt,.zip"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (file) void load(file);
                    }}
                  />
                </label>
              </>
            )}
          </>
        )}
        {loading && <p role="status">Reading chat on this device…</p>}
        {error && (
          <div role="alert">
            We couldn’t read this chat. Paste the client’s messages into
            Feedback instead.
            <button
              className="link"
              onClick={() => {
                dialog.current?.close();
                document
                  .querySelector<HTMLTextAreaElement>(
                    "main textarea[placeholder^='Paste']",
                  )
                  ?.focus();
              }}
            >
              Paste instead
            </button>
          </div>
        )}
        {!!messages.length && (
          <>
            <div className="row">
              <span>
                {messages.length} messages · {senders.length} senders
              </span>
              <button className="link" onClick={reset}>
                {live ? "Change file" : "Restart sample"}
              </button>
            </div>
            <p>Message time as shown in the export</p>
            <label>
              Client
              <select
                disabled={loading}
                value={client}
                onChange={(e) => chooseClient(e.target.value)}
              >
                <option value="">Choose a sender</option>
                {senders.map((sender) => (
                  <option key={sender} value={sender}>
                    {sender}
                  </option>
                ))}
              </select>
            </label>
            {messages.length > pageSize && (
              <div className="row">
                <button
                  disabled={!page}
                  onClick={() => {
                    setPage(page - 1);
                    list.current?.scrollTo(0, 0);
                  }}
                >
                  Earlier
                </button>
                <span>
                  {start + 1}–{Math.min(start + pageSize, messages.length)} of{" "}
                  {messages.length}
                </span>
                <button
                  disabled={start + pageSize >= messages.length}
                  onClick={() => {
                    setPage(page + 1);
                    list.current?.scrollTo(0, 0);
                  }}
                >
                  Later
                </button>
              </div>
            )}
            <div
              ref={list}
              className="chatList"
              role="group"
              aria-label="WhatsApp messages"
            >
              {messages
                .slice(start, start + pageSize)
                .map((message, offset) => {
                  const index = start + offset;
                  const asset = media.get(message.attachment ?? "");
                  return (
                    <label className="chatItem" key={index}>
                      <input
                        type="checkbox"
                        disabled={
                          loading ||
                          !message.text ||
                          !client ||
                          message.sender !== client
                        }
                        checked={selected.has(index)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.currentTarget.checked) next.add(index);
                          else next.delete(index);
                          choose(undefined);
                          warn("");
                          setSelected(next);
                        }}
                      />
                      <span>
                        <b>{message.sender}</b> · {message.time}
                        <br />
                        {message.text}
                        {message.attachment && (
                          <>
                            <br />
                            {message.attachment} ·{" "}
                            {message.attachment.split(".").pop()?.toUpperCase()}
                            {asset instanceof File ? (
                              <Thumbnail file={asset} />
                            ) : (
                              <small>
                                {" "}
                                ·{" "}
                                {asset ??
                                  "attachment not included in this export"}
                              </small>
                            )}
                          </>
                        )}
                      </span>
                    </label>
                  );
                })}
            </div>
            <p role="status">
              {selected.size} selected · {feedback.length} / 5,000 characters
            </p>
            {feedback.length > limit && (
              <p role="alert">
                Select fewer messages to fit the feedback limit.
              </p>
            )}
            <p>
              {live
                ? "Only selected text goes to Gemini when you generate a brief."
                : "Examples use fixed answers on this device."}
            </p>
            {selected.size > 0 && (
              <div className="creativeBox">
                <label>
                  What was sent for approval?
                  <select
                    disabled={loading}
                    aria-label="What was sent for approval?"
                    value={index}
                    onChange={(e) => {
                      choose(Number(e.target.value));
                      warn("");
                    }}
                  >
                    <option value={-1}>None</option>
                    {messages.map((m, i) =>
                      m.attachment ? (
                        <option key={i} value={i}>
                          {m.attachment} · {m.sender} · {m.time}
                        </option>
                      ) : null,
                    )}
                  </select>
                </label>
                {entry instanceof File ? (
                  <Thumbnail file={entry} />
                ) : (
                  index >= 0 && (
                    <p>
                      {entry ?? "attachment not included in this export"} Choose
                      another file or None.
                    </p>
                  )
                )}
                <small>{privacy}</small>
                {issue && <p role="alert">{issue}</p>}
              </div>
            )}
            {dirty && <p>Importing replaces your unsaved draft.</p>}
            <button
              className="primary"
              disabled={
                busy ||
                loading ||
                (index >= 0 && !(entry instanceof File)) ||
                !feedback.trim() ||
                feedback.length > limit
              }
              onClick={async () => {
                const last = messages.findLast(
                  (m, i) => m.sender === client && selected.has(i),
                );
                if (!last) return;
                const current = request.current;
                setLoading(true);
                try {
                  const creative =
                    entry instanceof File
                      ? await fingerprint(entry)
                      : undefined;
                  if (current === request.current) {
                    onImport(feedback, client, last.time, creative, invented);
                    dialog.current?.close();
                  }
                } catch {
                  warn(
                    "Could not fingerprint this file. Choose another or None.",
                  );
                } finally {
                  if (current === request.current) setLoading(false);
                }
              }}
            >
              {dirty ? "Replace draft with selection" : "Use selected messages"}
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
