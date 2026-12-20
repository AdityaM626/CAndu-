"use client";
import { useState, useRef } from "react";
import {
  MessagesSquare,
  ListChecks,
  MessageCircleQuestion,
  ArrowRight,
  Copy,
  Trash2,
  LockKeyhole,
  Quote,
  Mail,
  RefreshCw,
  TriangleAlert,
  FileText,
} from "lucide-react";

import { sendReply } from "../lib/gmail";
import { samples, limit, replyFor, type Draft } from "../lib/demo";
export default function Editor({
  sendToken,
  sent,
  draft,
  update,
  busy,
  wait,
}: {
  sendToken: string;
  sent: (item: Draft) => void;
  busy: boolean;
  wait: (b: boolean) => void;
  draft: Draft;
  update: (d: Draft) => void;
}) {
  const { feedback, asset, live, brief, done, reply } = draft;
  const [error, fail] = useState(""),
    [reviewed, review] = useState(false),
    [checked, approve] = useState(false),
    [copy, status] = useState(""),
    [quote, highlight] = useState("");
  const sending = useRef(false);
  const [delivery, notify] = useState("");
  async function deliver() {
    if (
      !draft.mail ||
      draft.sent ||
      !sendToken ||
      !reply?.trim() ||
      !valid ||
      sending.current ||
      busy
    )
      return;
    sending.current = true;
    wait(true);
    notify("Sending…");
    try {
      await sendReply(sendToken, draft.mail, reply);
      sent(draft);
      notify("");
    } catch (e) {
      notify(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message
          : "Delivery uncertain. Check Gmail Sent before retrying.",
      );
      sending.current = false;
    } finally {
      wait(false);
    }
  }
  const source = useRef<HTMLTextAreaElement>(null);
  function edit(patch: Partial<Draft>) {
    update({ ...draft, ...patch });
    review(false);
    approve(false);
    status("");
    fail("");
    highlight("");
  }
  function input(feedback: string) {
    edit({ feedback, brief: undefined, done: [], reply: undefined });
  }
  async function generate() {
    const fixture = samples.find((s) => s.feedback === feedback);
    if (!live && !fixture)
      return fail(
        "Mock mode supports unchanged examples only. Switch to Gemini for custom feedback.",
      );
    if (
      brief &&
      !confirm("Regenerate and replace the current checklist and reply?")
    )
      return;
    if (!live)
      return edit({ brief: fixture!.brief, done: [], reply: undefined });
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback }),
      });
      const data = await res.json();
      if (res.ok) edit({ brief: data, done: [], reply: undefined });
      else fail(data.error);
    } catch {
      fail("Couldn’t reach the local server. Retry.");
    } finally {
      wait(false);
    }
  }
  const tasks = brief?.edit_tasks || [],
    questions = brief?.clarifying_questions || [];
  const count = tasks.filter((_, i) => done[i]).length;
  const valid =
    !!(tasks.length + questions.length) &&
    tasks.every((x) => x.task.trim()) &&
    questions.every((x) => x.question.trim());
  const groups = [
    {
      title: "Edit checklist",
      Icon: ListChecks,
      items: tasks,
      empty: "Clear edit requests will appear here.",
    },
    {
      title: "Needs clarification",
      Icon: MessageCircleQuestion,
      items: questions,
      empty: "Questions for the client will appear here.",
    },
  ];
  function change(group: number, index: number, value?: string) {
    const next = structuredClone(brief!);
    const progress = [...done];
    if (value === undefined) {
      if (group) next.clarifying_questions.splice(index, 1);
      else {
        next.edit_tasks.splice(index, 1);
        progress.splice(index, 1);
      }
    } else if (group) next.clarifying_questions[index].question = value;
    else {
      next.edit_tasks[index].task = value;
      progress[index] = false;
    }
    edit({ brief: next, done: progress });
  }
  function locate(text: string) {
    highlight(text);
    const field = source.current!,
      start = feedback.indexOf(text);
    field.focus({ preventScroll: true });
    field.setSelectionRange(start, start + text.length);
    field.scrollIntoView({ block: "nearest" });
  }
  async function duplicate(isReply: boolean) {
    const text = isReply
      ? reply!
      : [
          "Revision Brief",
          asset.trim(),
          ...groups.map((g) =>
            g.items.length
              ? "\n" +
                g.title +
                "\n" +
                g.items
                  .map((x, i) =>
                    "task" in x
                      ? (done[i] ? "[x] " : "[ ] ") + x.task.trim()
                      : "- " +
                        (x.conflict ? "Conflict — " : "") +
                        x.question.trim(),
                  )
                  .join("\n")
              : "",
          ),
        ]
          .filter(Boolean)
          .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      status(isReply ? "Reply copied!" : "Copied!");
    } catch {
      fail("Clipboard blocked. Allow clipboard access and retry.");
    }
  }
  const template = brief ? replyFor(brief) : "";
  return (
    <div className="grid">
      <div className="column">
        <section>
          <div className="row">
            <h2>
              <MessagesSquare />
              Client feedback
            </h2>
            <button
              disabled={busy}
              className="link"
              onClick={() =>
                edit({
                  feedback: samples[0].feedback,
                  mail: undefined,
                  id: undefined,
                  sent: undefined,
                  brief: undefined,
                  reply: undefined,
                  done: [],
                })
              }
            >
              <FileText />
              Load example
            </button>
          </div>
          <label>
            Asset / version <span>(optional)</span>
            <input
              maxLength={100}
              disabled={busy}
              value={asset}
              placeholder="e.g. Launch reel · V2"
              onChange={(e) => edit({ asset: e.target.value })}
            />
          </label>
          <label>
            Feedback
            <textarea
              ref={source}
              disabled={busy}
              value={feedback}
              placeholder="Paste your client’s feedback here…"
              onChange={(e) => input(e.target.value)}
              onBlur={() => highlight("")}
            />
          </label>
          <small>{feedback.length} / 5,000</small>
          {feedback.length > limit && (
            <p role="alert">Shorten feedback to 5,000 characters.</p>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            className="primary"
            disabled={busy || !feedback.trim() || feedback.length > limit}
            onClick={generate}
          >
            {busy
              ? "Generating…"
              : brief
                ? "Regenerate brief"
                : "Generate brief"}
            {brief ? <RefreshCw /> : <ArrowRight />}
          </button>
          <p className="note">
            <LockKeyhole />
            {live
              ? "Generating sends feedback to Google Gemini. The label stays local."
              : "Mock mode uses fixed examples. Feedback stays local."}
          </p>
        </section>
        <section>
          <div className="row">
            <h2>
              <Mail />
              Client reply
            </h2>
            {reply !== undefined && (
              <button
                className="link"
                disabled={!valid || busy}
                onClick={() => {
                  if (
                    confirm(
                      "Replace your draft with the current checklist and questions?",
                    )
                  )
                    edit({ reply: template });
                }}
              >
                <RefreshCw />
                Refresh
              </button>
            )}
          </div>
          {reply === undefined ? (
            <>
              <p>
                Turn the checklist and questions into an editable message.
                Nothing is sent.
              </p>
              <button
                className="outline"
                disabled={!valid || busy}
                onClick={() => edit({ reply: template })}
              >
                Draft client reply
                <ArrowRight />
              </button>
            </>
          ) : (
            <>
              {draft.mail && (
                <p className="recipient">
                  To <b>{draft.mail.address}</b> · {draft.mail.subject}
                </p>
              )}
              <textarea
                aria-label="Client reply draft"
                disabled={busy}
                value={reply}
                onChange={(e) => edit({ reply: e.target.value })}
              />
              {reply !== template && (
                <p>
                  Draft differs from the current brief. Check both before
                  copying or sending.
                </p>
              )}
              <div className="row">
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!reply.trim() || !valid}
                    onChange={(e) => {
                      approve(e.target.checked);
                      status("");
                    }}
                  />
                  I’ve reviewed the reply
                </label>
                <button
                  className="outline"
                  disabled={!checked || !valid || busy}
                  onClick={() => duplicate(true)}
                >
                  <Copy />
                  {copy === "Reply copied!" ? copy : "Copy reply"}
                </button>
              </div>
              {draft.mail &&
                (draft.sent ? (
                  <p role="status">Reply sent to {draft.mail.address}</p>
                ) : (
                  <>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !valid ||
                        !reply.trim() ||
                        !sendToken ||
                        !draft.mail.reference
                      }
                      onClick={deliver}
                    >
                      <Mail />
                      Verify &amp; send reply
                    </button>
                    <p role="status">
                      {delivery ||
                        (!draft.mail.reference
                          ? "Message ID missing. Copy the reply instead."
                          : !sendToken
                            ? "Connect Gmail with send access to reply."
                            : "This confirms you reviewed the brief and reply and immediately sends this email.")}
                    </p>
                  </>
                ))}
            </>
          )}
        </section>
      </div>
      <div className="column" aria-live="polite">
        {groups.map(({ title, Icon, items, empty }, g) => (
          <section key={title} className={g ? "questions" : "tasks"}>
            <div className="row">
              <h2>
                <Icon />
                {title}
                <b>{items.length}</b>
              </h2>
              {!g && !!items.length && (
                <span>
                  {count} of {items.length} complete
                </span>
              )}
            </div>
            {!g && !!items.length && (
              <progress value={count} max={items.length} />
            )}
            {busy ? (
              <div className="empty">Reading feedback…</div>
            ) : !items.length ? (
              <div className="empty">
                {brief ? "No items in this section." : empty}
              </div>
            ) : (
              items.map((x, j) => {
                const id = title + " " + (j + 1);
                return (
                  <article
                    key={id}
                    className={quote === x.source_quote ? "selected" : ""}
                  >
                    {"conflict" in x && x.conflict && (
                      <strong className="warning">
                        <TriangleAlert />
                        Conflicting instructions
                      </strong>
                    )}
                    <div className="row">
                      {!g && (
                        <input
                          type="checkbox"
                          aria-label={"Complete task " + (j + 1)}
                          checked={!!done[j]}
                          onChange={(e) => {
                            const progress = [...done];
                            progress[j] = e.target.checked;
                            edit({ done: progress });
                          }}
                        />
                      )}
                      <textarea
                        aria-label={id}
                        rows={1}
                        value={"task" in x ? x.task : x.question}
                        onChange={(e) => change(g, j, e.target.value)}
                      />
                      <button
                        aria-label={"Remove " + id}
                        onClick={() => change(g, j)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <button
                      className="quote"
                      title="Highlight in feedback"
                      onClick={() => locate(x.source_quote)}
                    >
                      <Quote />“{x.source_quote}”
                    </button>
                  </article>
                );
              })
            )}
          </section>
        ))}
        <section className="review">
          <p>
            {brief && !valid
              ? "Fill or remove blank items. At least one item is needed."
              : "Check every suggestion against its quote. A match can still miss the meaning."}
          </p>
          <div className="row">
            <label>
              <input
                type="checkbox"
                disabled={!valid || busy}
                checked={reviewed}
                onChange={(e) => {
                  review(e.target.checked);
                  status("");
                }}
              />
              I’ve reviewed the brief
            </label>
            <button
              className="primary"
              disabled={!valid || !reviewed || busy}
              onClick={() => duplicate(false)}
            >
              <Copy />
              {copy === "Copied!" ? copy : "Copy brief"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
