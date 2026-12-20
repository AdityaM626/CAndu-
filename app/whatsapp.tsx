"use client";
import { useRef, useState, useEffect } from "react";
import { MessagesSquare } from "lucide-react";
import { limit } from "../lib/demo";
import {
  readExport,
  parseChat,
  sampleChat,
  selectedFeedback,
  type ChatMessage,
} from "../lib/whatsapp";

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
  onImport: (feedback: string, client: string, time: string) => void;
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
  const start = page * pageSize;

  useEffect(() => {
    if (!live && window.location.hash === "#sample-chat") {
      setMessages(parseChat(sampleChat));
      dialog.current?.showModal();
    }
  }, [live]);

  function chooseClient(sender: string) {
    setClient(sender);
    setSelected(new Set());
  }
  function reset() {
    request.current++;
    setMessages([]);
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
              ? "Choose client replies from a .txt or .zip export."
              : "Explore an invented conversation on this device."}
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
        {!messages.length && (
          <>
            {live && (
              <p>
                Read on this device. Only selected message text goes to Gemini
                when you generate a brief.
              </p>
            )}
            {!live && (
              <button
                className="outline sampleChat"
                onClick={() =>
                  void load(new File([sampleChat], "invented.txt"))
                }
              >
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
                  return (
                    <label className="chatItem" key={index}>
                      <input
                        type="checkbox"
                        disabled={!client || message.sender !== client}
                        checked={selected.has(index)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.currentTarget.checked) next.add(index);
                          else next.delete(index);
                          setSelected(next);
                        }}
                      />
                      <span>
                        <b>{message.sender}</b> · {message.time}
                        <br />
                        {message.text}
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
                : "Invented chat · Mock analysis stays on this device."}
            </p>
            {dirty && <p>Importing replaces your unsaved draft.</p>}
            <button
              className="primary"
              disabled={busy || !feedback.trim() || feedback.length > limit}
              onClick={() => {
                const last = messages.findLast(
                  (m, i) => m.sender === client && selected.has(i),
                );
                if (!last) return;
                onImport(feedback, client, last.time);
                dialog.current?.close();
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
