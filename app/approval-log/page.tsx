"use client";
import { CreativePanel } from "../creative";

import { useState, useEffect } from "react";
import { ArrowLeft, Download, History, ArrowRight } from "lucide-react";
import { records, unavailable } from "../../lib/record-client";
import {
  type ApprovalRecord,
  csv,
  sources,
  evidence,
  messageTime,
} from "../../lib/records";
import { titles, verdicts, componentName } from "../../lib/verdict";

const date = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));

function QuoteText({ row }: { row: ApprovalRecord }) {
  const covered = new Uint8Array(row.reply.length);
  for (const quote of new Set(evidence(row))) {
    if (!quote) continue;
    let i = row.reply.indexOf(quote);
    while (i >= 0) {
      covered.fill(1, i, i + quote.length);
      i = row.reply.indexOf(quote, i + 1);
    }
  }
  const parts = [];
  let start = 0;
  for (let i = 1; i <= row.reply.length; i++) {
    if (covered[i] === covered[start]) continue;
    const s = row.reply.slice(start, i);
    parts.push(covered[start] ? <mark key={start}>{s}</mark> : s);
    start = i;
  }
  return <div className="recordText">{parts}</div>;
}
function Decision({ row }: { row: ApprovalRecord }) {
  return (
    <>
      <span className="decisionBadge" data-verdict={row.decision}>
        {titles[row.decision]}
      </span>
      {row.approvals.some((a) => a.informal) && (
        <b className="informalTag">Informal</b>
      )}
    </>
  );
}
function Detail({
  row,
  newer,
}: {
  row: ApprovalRecord;
  newer?: ApprovalRecord;
}) {
  return (
    <section className="recordDetail">
      <div className="row">
        <a href="#">
          <ArrowLeft /> All records
        </a>
        {newer ? (
          <a href={"#" + newer.id}>
            Replaced · View newer record <ArrowRight />
          </a>
        ) : (
          <a className="outline" href={"/#correct-" + row.id}>
            Correct record
          </a>
        )}
      </div>
      {row.replaces_id && (
        <a href={"#" + row.replaces_id}>View original record</a>
      )}
      <div>
        <p>
          {sources[row.source]} · {row.label || "Untitled"}
        </p>
        <h2>
          <Decision row={row} />
          {row.client_name ? " by " + row.client_name : ""}
        </h2>
        <p>
          {messageTime(row)} · recorded {date(row.recorded_at)}
        </p>
      </div>
      <div>
        <CreativePanel key={row.id} item={row} />
        <h3>Caption sent to the client</h3>
        <div className="recordText">{row.caption || "No caption recorded"}</div>
      </div>
      <div>
        <h3>Client reply</h3>
        <QuoteText row={row} />
      </div>
      <div>
        <h3>Reviewed decision</h3>
        <ul>
          {row.approvals.map((a, i) => (
            <li key={"a" + i}>
              {a.informal ? "Informal approval" : "Approved"} ·{" "}
              {componentName(a.component)} — “{a.source_quote}”
            </li>
          ))}
          {row.edit_tasks.map((a, i) => (
            <li key={"e" + i}>
              Edit · {componentName(a.component)} — {a.task}
            </li>
          ))}
          {row.clarifying_questions.map((a, i) => (
            <li key={"q" + i}>
              {a.conflict ? "Conflict" : "Question"} ·{" "}
              {componentName(a.component)} — {a.question}
            </li>
          ))}
        </ul>
        {!!row.schedule_notes.length && (
          <>
            <h3>Schedule notes</h3>
            <ul>
              {" "}
              {row.schedule_notes.map((a, i) => (
                <li key={"s" + i}>{a.note}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      <p>
        {row.model === "mock" ? "Examples" : row.model} · Prompt{" "}
        {row.prompt_version}
      </p>
      <details>
        <summary>Label and caption SHA-256</summary>
        <code>{row.content_sha256}</code>
      </details>
    </section>
  );
}
function download(rows: ApprovalRecord[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "approval-log.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export default function Log() {
  const [dark, setDark] = useState(false);
  const [rows, setRows] = useState<ApprovalRecord[]>(),
    [error, fail] = useState(""),
    [id, open] = useState(""),
    [client, filter] = useState(""),
    [decision, choose] = useState("");
  useEffect(() => {
    try {
      setDark(localStorage.getItem("brief-theme") === "dark");
    } catch {}
    const sync = () => {
      open(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    sync();
    window.addEventListener("hashchange", sync);
    records()
      .then(setRows)
      .catch(() => fail(unavailable));
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const visible =
    rows?.filter(
      (r) =>
        (!decision || r.decision === decision) &&
        r.client_name.toLowerCase().includes(client.trim().toLowerCase()),
    ) ?? [];
  const record = rows?.find((r) => r.id === id);
  const replacements = new Map(
    rows?.filter((r) => r.replaces_id).map((r) => [r.replaces_id, r]),
  );
  return (
    <div className={dark ? "shell logShell dark" : "shell logShell"}>
      <main>
        <a href="/">
          <ArrowLeft /> Brief editor
        </a>
        <div className="row heading">
          <div>
            <h1>Approval log</h1>
            <p>
              Records for this browser workspace · Recorded times shown in your
              local time
            </p>
          </div>
          {!id && (
            <button
              className="primary"
              onClick={() => download(visible)}
              disabled={!visible.length}
            >
              <Download /> Export CSV
            </button>
          )}
        </div>
        {error ? (
          <section role="alert">
            {error}
            <button className="outline" onClick={() => location.reload()}>
              Try again
            </button>
          </section>
        ) : !rows ? (
          <p role="status">Loading records…</p>
        ) : id ? (
          record ? (
            <Detail row={record} newer={replacements.get(record.id)} />
          ) : (
            <section>
              Record unavailable in this workspace.<a href="#">All records</a>
            </section>
          )
        ) : !rows.length ? (
          <section className="emptyLog">
            <History />
            <h2>No approval records yet</h2>
            <p>
              Review a brief and choose Save approval record. The client’s
              reply, decision and evidence will appear here.
            </p>
            <a href="/">
              Open the editor <ArrowRight />
            </a>
            <a href="/#sample-chat">Try the invented sample chat</a>
          </section>
        ) : (
          <section>
            <div className="logFilters">
              <label>
                Client
                <input
                  type="search"
                  placeholder="Filter by client"
                  value={client}
                  onChange={(e) => filter(e.target.value)}
                />
              </label>
              <label>
                Decision
                <select
                  value={decision}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">All decisions</option>
                  {verdicts
                    .filter((v) => v !== "none")
                    .map((v) => (
                      <option key={v} value={v}>
                        {titles[v]}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                {visible.length} of {rows.length} records
              </p>
            </div>
            {!visible.length ? (
              <p>No records match these filters.</p>
            ) : (
              <div className="logTable">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Label",
                        "Client",
                        "Decision",
                        "Message time",
                        "Recorded",
                        "Source",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.id}>
                        <td data-label="Label">
                          <a href={"#" + r.id}>{r.label || "Untitled"}</a>
                          {replacements.has(r.id) && (
                            <div>
                              <a href={"#" + replacements.get(r.id)!.id}>
                                Replaced ↗
                              </a>
                            </div>
                          )}
                        </td>
                        <td data-label="Client">{r.client_name || "—"}</td>
                        <td data-label="Decision">
                          <Decision row={r} />
                        </td>
                        <td data-label="Message time">
                          {r.message_time || "time of message not captured"}
                        </td>
                        <td data-label="Recorded">{date(r.recorded_at)}</td>
                        <td data-label="Source">
                          {sources[r.source]}
                          {r.model === "mock" ? " · Examples" : " · Live AI"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <p className="workspaceNote">
          Records are stored in Supabase. Clearing browser storage loses access
          to this workspace.
        </p>
      </main>
    </div>
  );
}
