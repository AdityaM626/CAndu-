"use client";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import Script from "next/script";
import { Mail } from "lucide-react";
import {
  origin,
  sendScope,
  type Origin,
  scanInbox,
  type Match,
  body,
  gmail,
  gmailTime,
  header,
  scope,
  type Message,
  type Thread,
} from "../lib/gmail";

import { generation } from "../lib/records";
import { replyFor, type Draft, type Brief, type ImportInfo } from "../lib/demo";
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
type OAuth = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    callback: (result: { access_token?: string; scope?: string }) => void;
    error_callback: () => void;
  }): { requestAccessToken: () => void };
};

function gmailInfo(
  items: { from: string; time?: string; mail?: Origin }[],
): ImportInfo {
  const clients = new Set(
    items.map((m) => m.mail?.name || m.from).filter(Boolean),
  );
  return {
    source: "Gmail",
    client: Array.from(clients).join(", "),
    time: items.at(-1)?.time,
  };
}

export default function Gmail({
  knownThread,
  authorize,
  exists,
  complete,
  safe,
  busy,
  importText,
}: {
  knownThread: (id: string) => boolean;
  authorize: (token: string, connected: boolean) => void;
  exists: (id: string) => boolean;
  complete: (item: Draft, display: boolean) => boolean;
  safe: boolean;
  busy: boolean;
  importText: (
    text: string,
    subject: string,
    mail: Origin | undefined,
    imported: ImportInfo,
  ) => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [ready, setReady] = useState(false),
    [token, setToken] = useState(""),
    [query, setQuery] = useState(""),
    [threads, list] = useState<Thread[]>(),
    [messages, show] = useState<
      {
        mail?: Origin;
        id: string;
        from: string;
        time?: string;
        text: string;
        subject: string;
      }[]
    >(),
    [selected, select] = useState<string[]>([]),
    [loading, wait] = useState(false),
    [error, fail] = useState("");
  const session = useRef(0);
  const [auto, mode] = useState(true),
    [matches, found] = useState<Match[]>([]),
    [lastSender, sender] = useState(""),
    [notice, status] = useState(""),
    [scanning, scan] = useState(false),
    [retry, refresh] = useState(0);
  const imported = useRef(new Set<string>()),
    initial = useRef(true);
  const hasBrief = useEffectEvent((id: string) => knownThread(id));
  useEffect(() => {
    if (!token || !auto) return;
    let active = true,
      timer: number;
    let cache = new Map<string, Match[]>();
    async function check() {
      scan(true);
      try {
        const result = await scanInbox(token, cache, () => active, hasBrief);
        if (!active) return;
        cache = result.cache;
        found(result.items.filter((m) => !imported.current.has(m.id)));
        status(
          "Checked " +
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
        );
      } catch (e) {
        if (active)
          status(e instanceof Error ? e.message : "Gmail check failed.");
      } finally {
        if (active) {
          scan(false);
          timer = window.setTimeout(check, 60000);
        }
      }
    }
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token, auto, retry]);
  function load(m: Match) {
    if (!importText(m.text, m.subject.slice(0, 100), m.mail, gmailInfo([m])))
      return;
    sender(m.from);
    imported.current.add(m.id);
    found((prev) => prev.filter((x) => x.id !== m.id));
  }
  const [problem, explain] = useState("");
  const [progress, report] = useState("");
  const finish = useEffectEvent(
    (m: Match, brief: Brief, meta: Draft["generation"]) => {
      const item: Draft = {
        id: "gmail-" + m.id,
        asset: m.subject.slice(0, 100),
        feedback: m.text,
        mail: m.mail,
        imported: gmailInfo([m]),
        live: true,
        brief,
        generation: meta,
        done: [],
        reply: brief.evidence_review?.length
          ? undefined
          : replyFor(brief, m.subject),
      };
      if (!complete(item, initial.current && safe && !dialog.current?.open))
        throw Error("Could not save. Check browser storage.");
      initial.current = false;
      sender(m.from);
    },
  );
  const alreadySaved = useEffectEvent((id: string) => exists(id));
  const [failed, skip] = useState<string[]>([]);
  useEffect(() => {
    if (!auto || !token) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function processMatches() {
      for (const m of matches) {
        if (signal.aborted) return;
        if (imported.current.has(m.id) || alreadySaved(m.id)) {
          imported.current.add(m.id);
          continue;
        }
        if (!m.mail || m.text.length > 5000 || failed.includes(m.id)) continue;
        report("Creating brief for " + m.mail.name + "…");
        try {
          const res = await fetch("/api/brief", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ feedback: m.text }),
            signal,
          });
          const data = await res.json();
          if (signal.aborted) return;
          if (!res.ok) throw Error(data.error || "Generation failed.");
          if (data.verdict !== "none") finish(m, data, generation(res));
          imported.current.add(m.id);
        } catch (e) {
          if (signal.aborted) return;
          skip((prev) => [...prev, m.id]);
          explain(e instanceof Error ? e.message : "Generation failed.");
          return;
        }
      }
      if (!signal.aborted) {
        report("");
        if (matches.some((m) => imported.current.has(m.id)))
          found((prev) => prev.filter((m) => !imported.current.has(m.id)));
      }
    }
    void processMatches();
    return () => controller.abort();
  }, [matches, auto, token, failed]);
  function clear() {
    sender("");
    skip([]);
    report("");
    imported.current.clear();
    initial.current = true;
    found([]);
    status("");
    scan(false);
    mode(true);
    session.current++;
    authorize("", false);
    setToken("");
    list(undefined);
    show(undefined);
    select([]);
    setQuery("");
    fail("");
    wait(false);
  }
  async function request(work: () => Promise<() => void>) {
    const current = session.current;
    wait(true);
    fail("");
    try {
      const apply = await work();
      if (current === session.current) apply();
    } catch (e) {
      if (current === session.current)
        fail(e instanceof Error ? e.message : "Could not read Gmail.");
    } finally {
      if (current === session.current) wait(false);
    }
  }
  function search(access: string) {
    return request(async () => {
      const data = await gmail<{ threads?: Thread[] }>(
        access,
        "?maxResults=10&q=" + encodeURIComponent(query.trim() || "in:inbox"),
      );
      return () => list(data.threads || []);
    });
  }
  function connect() {
    const current = session.current;
    function denied() {
      if (current === session.current) {
        wait(false);
        fail(
          "Gmail access wasn’t granted. Allow pop-ups and read access to try again.",
        );
      }
    }
    wait(true);
    fail("");
    try {
      const oauth = (
        window as Window & { google?: { accounts: { oauth2: OAuth } } }
      ).google?.accounts.oauth2;
      if (!oauth || !clientId) return denied();
      oauth
        .initTokenClient({
          client_id: clientId,
          scope: scope + " " + sendScope,
          include_granted_scopes: false,
          error_callback: denied,
          callback: (r) => {
            if (session.current !== current) return;
            if (!r.access_token || !r.scope?.split(" ").includes(scope))
              return denied();
            authorize(
              r.scope.split(" ").includes(sendScope) ? r.access_token : "",
              true,
            );
            setToken(r.access_token);
            if (auto) {
              wait(false);
              dialog.current?.close();
            } else void search(r.access_token);
          },
        })
        .requestAccessToken();
    } catch {
      denied();
    }
  }
  function openThread(id: string) {
    return request(async () => {
      const data = await gmail<{ messages: Message[] }>(
        token,
        "/" + encodeURIComponent(id) + "?format=full",
      );
      const items = data.messages
        .filter((m) => !m.labelIds?.includes("DRAFT"))
        .map((m) => ({
          mail: origin(m, id),
          time: gmailTime(m),
          id: m.id,
          from: header(m.payload, "from"),
          subject: header(m.payload, "subject"),
          text: body(m.payload),
        }));
      return () => {
        show(items);
        select([]);
      };
    });
  }
  const chosen = messages?.filter((m) => selected.includes(m.id)) || [];
  const text = chosen.map((m) => m.text).join("\n\n");
  return (
    <>
      <div className="inbox">
        <div className="inboxBar">
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              if (token) {
                mode(false);
                void search(token);
              }
              setOpened(true);
              dialog.current?.showModal();
            }}
          >
            <Mail />
            {token ? "Manual search" : "Import from Gmail"}
          </button>
          {!token ? (
            <span>Needs a Google account on this demo's test list.</span>
          ) : (
            <>
              {auto ? (
                <>
                  <span role="status">
                    {scanning ? "Reading Gmail…" : notice} · {matches.length}{" "}
                    pending
                  </span>
                  <button
                    disabled={scanning}
                    onClick={() => refresh((n) => n + 1)}
                  >
                    Check now
                  </button>
                </>
              ) : (
                <button onClick={() => mode(true)}>
                  Resume automatic reading
                </button>
              )}
              {auto && <button onClick={() => mode(false)}>Pause</button>}
              <button disabled={busy} onClick={clear}>
                Disconnect
              </button>
            </>
          )}
        </div>
        {token && auto && (
          <>
            <p>
              {lastSender && <strong>Last import from {lastSender}</strong>}{" "}
              Checks every minute while this page is open. Gemini creates briefs
              automatically. Review replies before sending.
            </p>
            {progress && <p role="status">{progress}</p>}
            {failed.length > 0 && <p role="alert">{problem}</p>}
            {failed.length > 0 && (
              <button onClick={() => skip([])} title={problem}>
                Retry failed briefs ({failed.length})
              </button>
            )}
            {matches.map((m) => (
              <button
                className="conversation"
                key={m.id}
                disabled={
                  busy ||
                  (!!m.mail && m.text.length <= 5000 && !failed.includes(m.id))
                }
                onClick={() => load(m)}
              >
                <b>{m.subject || "No subject"}</b> · {m.from} —{" "}
                {m.text.slice(0, 100)}
              </button>
            ))}
          </>
        )}
      </div>
      <dialog
        className="gmail"
        ref={dialog}
        onClose={() => {
          if (!token) clear();
          else {
            show(undefined);
            list(undefined);
            select([]);
            fail("");
            setQuery("");
            session.current++;
            wait(false);
          }
        }}
        aria-label="Import from Gmail"
      >
        <div className="row">
          <h2>Import from Gmail</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {!opened ? null : !clientId ? (
          <p>
            Gmail import needs a Google OAuth client ID. You can still paste
            feedback in the editor.
          </p>
        ) : !token ? (
          <>
            <Script
              src="https://accounts.google.com/gsi/client"
              onReady={() => setReady(true)}
              onError={() =>
                fail(
                  "Google sign-in could not load. Check your connection and reload.",
                )
              }
            />
            <p>
              Gmail access lets you read mail and send verified replies.
              Automatic reading checks up to 20 recent inbox conversations from
              the last 14 days every minute. Matching message text is
              automatically sent to Gemini. Briefs and replies are saved under
              client names in this browser.
            </p>
            <p>
              Uncheck automatic reading for manual selection. Only Verify &amp;
              send emails a client.
            </p>
            <label className="autoChoice">
              <input
                type="checkbox"
                checked={auto}
                disabled={loading}
                onChange={(e) => mode(e.target.checked)}
              />
              Read feedback automatically and generate briefs
            </label>
            <button
              className="primary"
              disabled={!ready || loading}
              onClick={connect}
            >
              Connect Gmail
            </button>
          </>
        ) : (
          <>
            <div className="row">
              {messages ? (
                <button
                  disabled={loading}
                  onClick={() => {
                    show(undefined);
                    fail("");
                  }}
                >
                  ← Conversations
                </button>
              ) : (
                <span>Recent conversations</span>
              )}
              <button onClick={clear}>End session</button>
            </div>
            {!messages ? (
              <>
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!loading) void search(token);
                  }}
                >
                  <input
                    aria-label="Search Gmail"
                    placeholder="From, subject or Gmail search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <button disabled={loading}>Search</button>
                </form>
                {threads?.map((t) => (
                  <button
                    className="conversation"
                    key={t.id}
                    disabled={loading}
                    onClick={() => openThread(t.id)}
                  >
                    {t.snippet || "Open conversation"}
                  </button>
                ))}
                {!loading && threads?.length === 0 && (
                  <p>No matching conversations.</p>
                )}
              </>
            ) : (
              <>
                <h3>{messages[0]?.subject || "No subject"}</h3>
                <p>
                  Select client messages. Review quoted replies and signatures
                  before generating. Attachments are excluded.
                </p>
                {messages.map((m) => (
                  <label key={m.id} className="email">
                    <input
                      type="checkbox"
                      disabled={!m.text}
                      checked={selected.includes(m.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, m.id]
                            : selected.filter((id) => id !== m.id),
                        )
                      }
                    />
                    <span>
                      {m.from}
                      <br />
                      {m.text || "No readable text"}
                    </span>
                  </label>
                ))}
                <p>
                  Import replaces the current editor with a new Live AI draft.
                  Unsaved edits will be lost.
                </p>
                <button
                  className="primary"
                  disabled={!text}
                  onClick={() => {
                    if (
                      !importText(
                        text,
                        chosen[0].subject.slice(0, 100),
                        chosen.every(
                          (m) => m.mail?.address === chosen[0].mail?.address,
                        )
                          ? chosen.at(-1)?.mail
                          : undefined,
                        gmailInfo(chosen),
                      )
                    )
                      return;
                    chosen.forEach((m) => imported.current.add(m.id));
                    sender("");
                    found([]);
                    dialog.current?.close();
                  }}
                >
                  Import selected ({chosen.length})
                </button>
              </>
            )}
          </>
        )}
        {loading && <p role="status">Waiting for Gmail…</p>}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
