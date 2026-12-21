"use client";
import { CreativePanel } from "./creative";
import { useState, useRef } from "react";
import {
  Check,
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

import {
  consistent,
  summary,
  informalNotice,
  type Component,
  componentName,
  titles,
} from "../lib/verdict";
import { records, unavailable } from "../lib/record-client";
import { generation, snapshot } from "../lib/records";
import { sampleBrief } from "../lib/whatsapp";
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
  const [recordId, savedRecord] = useState("");
  const [recordError, recordFail] = useState("");
  const saving = useRef(false);
  async function saveRecord() {
    if (!valid || !reviewed || busy || recordId || saving.current) return;
    saving.current = true;
    wait(true);
    recordFail("");
    try {
      const [saved] = await records(snapshot(draft));
      savedRecord(saved.id);
    } catch (e) {
      recordFail(e instanceof Error ? e.message : unavailable);
    } finally {
      saving.current = false;
      wait(false);
    }
  }
  const info = draft.imported;
  const attribution =
    info &&
    [
      info.source,
      info.client,
      info.time &&
        (info.source === "WhatsApp export"
          ? info.time + " (time as shown in the export)"
          : info.time),
    ]
      .filter(Boolean)
      .join(" · ");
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
    if (Object.keys(patch).some((k) => k !== "reply" && k !== "done")) {
      savedRecord("");
      recordFail("");
    }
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
    const fixture = live
      ? undefined
      : (samples.find((s) => s.feedback === feedback)?.brief ??
        (draft.imported?.source === "WhatsApp export"
          ? sampleBrief(feedback)
          : undefined));
    if (!live && !fixture)
      return fail(
        "Examples use fixed answers. For the dispute, select only Priya’s 5 Dec reply at 9:48:30 AM. Switch to Live AI for other text.",
      );
    if (
      brief &&
      !confirm("Regenerate and replace the current checklist and reply?")
    )
      return;
    if (!live) return edit({ brief: fixture!, done: [], reply: undefined });
    wait(true);
    fail("");
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback }),
      });
      const data = await res.json();
      if (res.ok)
        edit({
          generation: generation(res),
          brief: data,
          done: [],
          reply: undefined,
        });
      else fail(data.error);
    } catch {
      fail("Couldn’t reach the server. Retry.");
    } finally {
      wait(false);
    }
  }
  const tasks = brief?.edit_tasks || [],
    questions = brief?.clarifying_questions || [];
  const count = tasks.filter((_, i) => done[i]).length;
  // Legacy drafts keep their original checklist until the user regenerates.
  const result = brief?.verdict ? brief : undefined;
  const pending = result?.evidence_review;
  const warning = result && !pending?.length ? informalNotice(result) : "";
  const valid =
    !!result &&
    result.verdict !== "none" &&
    consistent(result) &&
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
      selected = text.replace(/\r\n?/g, "\n"),
      start = field.value.indexOf(selected);
    field.focus({ preventScroll: true });
    if (start >= 0) field.setSelectionRange(start, start + selected.length);
    field.scrollIntoView({ block: "nearest" });
  }
  function evidenceLabel(component: Component) {
    if (
      component === "whole_post" &&
      result &&
      (result.verdict === "approved_with_changes" ||
        result.schedule_notes.length > 0)
    ) {
      return "excluding open items";
    }
    return componentName(component);
  }
  async function duplicate(isReply: boolean) {
    const text = isReply
      ? reply!
      : [
          "Revision Brief",
          asset.trim(),
          attribution,
          result && titles[result.verdict],
          warning,
          result && summary(result),
          ...(result?.approvals || []).map(
            (a) =>
              "Evidence (" +
              evidenceLabel(a.component) +
              ") “" +
              a.source_quote +
              "”",
          ),
          ...(result?.schedule_notes || []).map((n) => "Schedule: " + n.note),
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
  const template = result ? replyFor(result, asset) : "";
  function evidence(text: string) {
    return (
      <button
        className="quote"
        title="Highlight in feedback"
        onClick={() => locate(text)}
      >
        <Quote />“{text}”
      </button>
    );
  }
  return (
    <div className="grid">
      <div className="column">
        <section>
          <div className="row">
            <h2>
              <MessagesSquare />
              Client feedback
            </h2>
            {!live && (
              <button
                disabled={busy}
                className="link"
                onClick={() =>
                  edit({
                    feedback: samples.find((s) => s.name === "Launch reel")!
                      .feedback,
                    mail: undefined,
                    imported: undefined,
                    clientName: undefined,
                    caption: undefined,
                    creative: undefined,
                    generation: undefined,
                    replacesId: undefined,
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
            )}
          </div>
          <label>
            Asset / version <span>(optional)</span>
            <input
              maxLength={100}
              disabled={busy}
              value={asset}
              placeholder={
                live ? "Asset name or version" : "e.g. Launch reel · V2"
              }
              onChange={(e) => edit({ asset: e.target.value })}
            />
          </label>
          <label>
            Client name <span>(optional)</span>
            <input
              disabled={busy}
              maxLength={200}
              value={draft.clientName ?? info?.client ?? draft.mail?.name ?? ""}
              onChange={(e) => edit({ clientName: e.target.value })}
            />
          </label>
          <label>
            Caption sent to the client <span>(optional)</span>
            <textarea
              className="captionSent"
              disabled={busy}
              maxLength={5000}
              value={draft.caption ?? ""}
              onChange={(e) => edit({ caption: e.target.value })}
            />
          </label>
          <CreativePanel
            item={draft.creative}
            change={(creative) => edit({ creative })}
          />
          {attribution && <p className="importInfo">{attribution}</p>}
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
              ? "Only feedback goes to Gemini when you generate."
              : "Examples use fixed answers on this device."}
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
                {warning ? "Draft confirmation" : "Draft client reply"}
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
        {brief && !result && (
          <section>
            Older brief · Generate again to assess approval. Your original
            checklist is still available.
          </section>
        )}
        {result && !busy && (
          <>
            <section
              className="decision"
              data-verdict={consistent(result) ? result.verdict : "unclear"}
            >
              <div>
                <small>Client decision</small>
                <h2>
                  {consistent(result)
                    ? titles[result.verdict]
                    : "Review required"}
                </h2>
                <p>
                  {pending?.length || consistent(result)
                    ? summary(result)
                    : "Your edits no longer match the verdict. Regenerate before review."}
                </p>
              </div>
              {warning && <p className="informal">{warning}</p>}
              {!!pending?.length && (
                <div role="alert" className="evidenceReview">
                  <b>Human review required</b>
                  <p>
                    Gemini couldn’t verify these quotes. The affected items are
                    excluded.
                  </p>
                  <ul>
                    {pending.map(({ kind, component, position }) => (
                      <li key={kind + position}>
                        {
                          {
                            approvals: "Approval",
                            edit_tasks: "Edit",
                            schedule_notes: "Schedule note",
                            clarifying_questions: "Question",
                          }[kind]
                        }{" "}
                        {position} · {componentName(component)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {result.approvals.map((a, i) => (
                <article
                  key={i}
                  className={quote === a.source_quote ? "selected" : ""}
                >
                  <b>
                    Evidence · {evidenceLabel(a.component)}
                    {a.informal ? " · informal" : ""}
                  </b>
                  {evidence(a.source_quote)}
                </article>
              ))}
            </section>
            {result.schedule_notes.length > 0 && (
              <section>
                <h2>Schedule notes</h2>
                {result.schedule_notes.map((n, i) => (
                  <article
                    key={i}
                    className={quote === n.source_quote ? "selected" : ""}
                  >
                    <b>{n.note}</b>
                    {evidence(n.source_quote)}
                  </article>
                ))}
              </section>
            )}
          </>
        )}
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
                    {x.component && <small>{componentName(x.component)}</small>}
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
          {draft.replacesId && (
            <p>
              Saving this correction creates a new record. The original stays in
              your log.
            </p>
          )}
          {warning && <p className="informal">{warning}</p>}
          <p>
            {pending?.length
              ? "Check the original message and regenerate to resolve missing evidence."
              : result?.verdict === "none"
                ? "There’s no content decision to confirm."
                : result && !valid
                  ? "Check blank items and make sure edits still match the verdict."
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
          {recordId ? (
            <div className="recordSuccess" role="status">
              <strong>
                <Check /> Approval record saved
              </strong>
              <p>
                Your reviewed decision and evidence are in the log. No email was
                sent.
              </p>
              <a href={"/approval-log#" + recordId}>
                View in approval log <ArrowRight />
              </a>
            </div>
          ) : (
            <div className="recordSave">
              <p>
                Supabase saves the reviewed brief, label, caption, client,
                feedback and any file fingerprint. No email is sent.
              </p>
              <button
                type="button"
                className="primary"
                disabled={!valid || !reviewed || busy}
                onClick={saveRecord}
              >
                {saving.current ? "Saving record…" : "Save approval record"}
              </button>
              {recordError && <p role="alert">{recordError}</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
