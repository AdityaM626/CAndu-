"use client";
import { useRef, useEffect, useState } from "react";
import {
  Layers,
  Plus,
  PanelLeft,
  Mail,
  MailOpen,
  History,
  Trash2,
  Monitor,
  ChevronRight,
  FlaskConical,
  Sparkles,
  Bookmark,
  Check,
  Clapperboard,
  Film,
  Sun,
  Moon,
} from "lucide-react";
import { type Origin } from "../lib/gmail";
import { samples, type Draft } from "../lib/demo";
import WhatsAppImport from "./whatsapp";
import { records, unavailable } from "../lib/record-client";
import { correction } from "../lib/records";
import Gmail from "./gmail";
import Editor from "./editor";
const key = "revision-brief.history.v1";
const modeKey = "revision-brief.mode";
const blank: Draft = { asset: "", feedback: "", live: false, done: [] };
function sample(i: number): Draft {
  const { name, feedback, brief } = samples[i];
  return { ...blank, asset: name, feedback, brief };
}
export default function Page() {
  const [ready, setReady] = useState(false);
  const [groupClosed, setGroupClosed] = useState<Record<string, boolean>>({});
  const [connected, setConnected] = useState(false);
  const [sendToken, authorize] = useState("");
  const modeDialog = useRef<HTMLDialogElement>(null);
  const latest = useRef<Draft[]>([]);
  const [busy, wait] = useState(false),
    [draft, set] = useState(() => sample(0)),
    [saved, history] = useState<Draft[]>([]),
    [mobile, menu] = useState(false),
    [collapsed, collapse] = useState(false),
    [dark, theme] = useState(false),
    [epoch, restart] = useState(0),
    [dirty, change] = useState(false),
    [notice, message] = useState("");
  useEffect(() => {
    try {
      theme(localStorage.getItem("brief-theme") === "dark");
      const target = location.hash.slice(1);
      if (target.startsWith("correct-")) {
        wait(true);
        void records()
          .then((rows) => {
            const id = target.slice(8);
            const original = rows.find((r) => r.id === id);
            if (!original || rows.some((r) => r.replaces_id === id))
              return message(
                "Open the latest record in the approval log to correct it.",
              );
            set(correction(original));
            restart((n) => n + 1);
            change(true);
            window.history.replaceState(null, "", "/");
          })
          .catch(() => {
            message(unavailable);
          })
          .finally(() => {
            wait(false);
          });
      }
      if (
        target !== "sample-chat" &&
        !target.startsWith("correct-") &&
        localStorage.getItem(modeKey) === "gemini"
      )
        set({ ...blank, live: true });
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(data)) throw Error();
      for (const item of data)
        item.unread ??= !item.sent && !item.done?.some(Boolean);
      latest.current = data;
      history(data);
    } catch {
      message("Local history unavailable.");
    } finally {
      setReady(true);
    }
  }, []);
  function persist(list: Draft[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      latest.current = list;
      history(list);
      message("");
      return true;
    } catch {
      message("Couldn’t save history. Check browser storage.");
      return false;
    }
  }
  function open(next: Draft) {
    if (dirty && !confirm("Discard unsaved changes?")) return;
    loadDraft(next);
  }
  function switchMode() {
    modeDialog.current?.close();
    const live = !draft.live;
    authorize("");
    setConnected(false);
    loadDraft(live ? { ...blank, live: true } : sample(0));
    try {
      localStorage.setItem(modeKey, live ? "gemini" : "mock");
    } catch {
      message("Couldn’t remember this workspace on this device.");
    }
  }
  function loadDraft(next: Draft) {
    set(next);
    change(false);
    restart(epoch + 1);
    menu(false);
  }
  function mark(item: Draft, unread: boolean) {
    const next = { ...item, unread };
    if (!persist(latest.current.map((x) => (x.id === item.id ? next : x))))
      return;
    if (draft.id === item.id) set((current) => ({ ...current, unread }));
    return next;
  }
  function attend(item: Draft) {
    if (item.id !== draft.id && dirty && !confirm("Discard unsaved changes?"))
      return;
    const next = item.unread ? (mark(item, false) ?? item) : item;
    if (item.id !== draft.id) {
      set(next);
      change(false);
      restart((n) => n + 1);
    }
    menu(false);
  }
  function save() {
    const item = {
      ...draft,
      unread: false,
      id: draft.id || crypto.randomUUID(),
    };
    if (persist([item, ...saved.filter((x) => x.id !== item.id)])) {
      set(item);
      change(false);
    }
  }
  function remove(id: string) {
    if (!confirm("Delete this saved brief from this browser?")) return;
    if (persist(saved.filter((x) => x.id !== id)) && draft.id === id) {
      set({ ...draft, id: undefined });
      change(true);
    }
  }
  if (!ready) return <p role="status">Loading editor…</p>;
  const workspace = saved.filter((item) => Boolean(item.live) === draft.live);
  return (
    <div
      className={[
        "shell",
        dark ? "dark" : "",
        collapsed ? "collapsed" : "",
        mobile ? "open" : "",
      ].join(" ")}
    >
      {mobile && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => menu(false)}
        />
      )}
      <aside>
        <strong>
          <i>
            <Layers />
          </i>
          Revision Brief
        </strong>
        <a className="logLink" href="/approval-log">
          <History />
          Approval log
        </a>
        <fieldset disabled={busy}>
          <button
            className="primary new"
            onClick={() => open({ ...blank, live: draft.live })}
          >
            <Plus />
            New brief
          </button>
          {!draft.live && (
            <>
              {" "}
              <h3>Examples</h3>
              {samples.map((s, i) => {
                const Icon = [Clapperboard, Film, Sun][i] ?? Layers;
                return (
                  <button
                    key={s.name}
                    className={
                      !draft.live && !draft.id && draft.feedback === s.feedback
                        ? "active"
                        : ""
                    }
                    onClick={() => open(sample(i))}
                  >
                    <Icon />
                    {s.name}
                  </button>
                );
              })}
            </>
          )}
          <h3>
            <History />
            Saved briefs
          </h3>

          {!workspace.length && <p>Save a brief to revisit it here.</p>}
          {[true, false].map((unread) => {
            const items = workspace.filter((x) => !!x.unread === unread);
            const label = unread ? "Unread" : "Read";
            const groupKey = String(draft.live) + label;
            const Icon = unread ? Mail : MailOpen;
            return (
              <div
                key={label}
                className="briefGroup"
                role="group"
                aria-label={label}
              >
                <h4>
                  <button
                    aria-expanded={!groupClosed[groupKey]}
                    onClick={() =>
                      setGroupClosed((old) => ({
                        ...old,
                        [groupKey]: !old[groupKey],
                      }))
                    }
                  >
                    <Icon />
                    {label}
                    {draft.live && connected && <span>{items.length}</span>}
                    <ChevronRight />
                  </button>
                </h4>
                {!groupClosed[groupKey] && !items.length && (
                  <p>{unread ? "All caught up" : "No read briefs yet"}</p>
                )}
                {!groupClosed[groupKey] &&
                  items.map((x) => (
                    <div className="row savedRow" key={x.id}>
                      <button
                        className={draft.id === x.id ? "active" : ""}
                        onClick={() => attend(x)}
                      >
                        {unread && <i className="unreadDot" />}
                        {x.mail ? (
                          <span className="clientName" title={x.mail.address}>
                            {x.mail.name}
                            <small>
                              {x.brief?.evidence_review?.length
                                ? "Review needed · "
                                : x.sent
                                  ? "Sent · "
                                  : ""}
                              {x.asset || "No subject"}
                            </small>
                          </span>
                        ) : (
                          <span>
                            {x.asset.trim() ||
                              x.imported?.client ||
                              "Untitled brief"}
                          </span>
                        )}
                      </button>
                      <button
                        className="markBrief"
                        title={unread ? "Mark as read" : "Mark as unread"}
                        aria-label={`Mark ${x.mail?.name || x.asset || "brief"} as ${unread ? "read" : "unread"}`}
                        onClick={() => mark(x, !unread)}
                      >
                        {unread ? <MailOpen /> : <Mail />}
                      </button>
                      <button
                        aria-label={"Delete " + x.asset}
                        onClick={() => remove(x.id!)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
              </div>
            );
          })}
        </fieldset>
        <p className="foot">
          <Monitor />
          Briefs saved locally · Records in Supabase
        </p>
      </aside>
      <div className="workspace">
        <header>
          <button
            aria-label="Toggle sidebar"
            onClick={() =>
              matchMedia("(max-width: 800px)").matches
                ? menu(!mobile)
                : collapse(!collapsed)
            }
          >
            <PanelLeft />
          </button>
          <span>Workspace</span>
          <ChevronRight />
          <b>Brief editor</b>
          <div className="toggle">
            {["Examples", "Live AI"].map((name, i) => (
              <button
                disabled={busy}
                key={name}
                aria-pressed={draft.live === !!i}
                onClick={() => {
                  if (draft.live === !!i) return;
                  if (dirty) modeDialog.current?.showModal();
                  else switchMode();
                }}
              >
                {i ? <Sparkles /> : <FlaskConical />}
                {name}
              </button>
            ))}
          </div>
          <button
            aria-label="Toggle theme"
            onClick={() => {
              theme(!dark);
              try {
                localStorage.setItem("brief-theme", dark ? "light" : "dark");
              } catch {}
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        <p className="modeHint">
          {draft.live
            ? "Live AI: your text is sent to Google Gemini"
            : "Examples: fixed sample answers, no AI call"}
        </p>
        <dialog
          className="modeDialog"
          ref={modeDialog}
          aria-labelledby="modeTitle"
          aria-describedby="modeDetails"
        >
          <h2 id="modeTitle">
            Switch to {draft.live ? "Examples" : "Live AI"}?
          </h2>
          <p id="modeDetails">
            Switching discards this unsaved draft. Saved briefs stay in their
            own workspace.
            {!draft.live &&
              " Gemini receives your feedback only when you generate a brief."}
          </p>
          <div>
            <button
              className="outline"
              onClick={() => modeDialog.current?.close()}
            >
              Cancel
            </button>
            <button className="primary" onClick={switchMode}>
              Switch mode
            </button>
          </div>
        </dialog>
        <main>
          <div className="row heading">
            <div>
              <h1>{draft.asset.trim() || "New brief"}</h1>
              <p className="purpose">
                Turn a client's reply into a clear decision: what they approved,
                what they want changed, and the exact words that prove it.
              </p>
              <p>
                {dirty
                  ? "Unsaved changes"
                  : draft.id
                    ? "Saved locally"
                    : "Private draft"}
              </p>
            </div>
            <button
              className="outline"
              disabled={
                busy || !draft.feedback.trim() || (!!draft.id && !dirty)
              }
              title="Store feedback and edits in this browser"
              onClick={save}
            >
              {draft.id && !dirty ? (
                <>
                  <Check />
                  Saved
                </>
              ) : (
                <>
                  <Bookmark />
                  Save brief
                </>
              )}
            </button>
          </div>
          {draft.replacesId && (
            <p className="importInfo">
              Correcting a record · Review and save to add a replacement.{" "}
              <a href={"/approval-log#" + draft.replacesId}>View original</a>
            </p>
          )}
          {notice && <p role="alert">{notice}</p>}
          <div className="imports">
            <WhatsAppImport
              key={String(draft.live)}
              live={draft.live}
              busy={busy}
              dirty={dirty}
              onImport={(feedback, client, time, creative, invented) => {
                loadDraft({
                  ...blank,
                  live: draft.live,
                  ...(invented
                    ? {
                        asset: "Lumeya winter range carousel",
                        caption:
                          "Winter skin, sorted. Meet the new Lumeya Barrier range, from ₹549. Link in bio.",
                      }
                    : {}),
                  feedback,
                  creative,
                  imported: { source: "WhatsApp export", client, time },
                });
                change(true);
              }}
            />

            {draft.live && (
              <Gmail
                busy={busy}
                authorize={(token, active) => {
                  authorize(token);
                  setConnected(active);
                }}
                knownThread={(thread) =>
                  latest.current.some(
                    (x) =>
                      x.mail?.thread === thread &&
                      !!x.brief &&
                      x.brief.verdict !== "none",
                  )
                }
                exists={(id) => latest.current.some((x) => x.mail?.id === id)}
                complete={(item, display) => {
                  if (latest.current.some((x) => x.mail?.id === item.mail?.id))
                    return true;
                  item = { ...item, unread: true };
                  if (!persist([item, ...latest.current])) return false;
                  if (
                    display &&
                    !busy &&
                    !dirty &&
                    !draft.id &&
                    !draft.feedback
                  )
                    open(item);
                  return true;
                }}
                safe={!busy && !dirty && !draft.id && !draft.feedback}
                importText={(
                  feedback,
                  asset,
                  mail: Origin | undefined,
                  imported,
                ) => {
                  if (
                    busy ||
                    (dirty &&
                      !confirm("Replace unsaved changes with Gmail feedback?"))
                  )
                    return false;
                  set({
                    ...blank,
                    feedback,
                    asset,
                    mail,
                    imported,
                    live: true,
                  });
                  restart((n) => n + 1);
                  change(true);
                  return true;
                }}
              />
            )}
          </div>
          <Editor
            busy={busy}
            wait={wait}
            sendToken={sendToken}
            sent={(item) => {
              const savedItem = {
                ...item,
                id: item.id || crypto.randomUUID(),
                sent: true,
                unread: false,
              };
              set(savedItem);
              change(
                !persist([
                  savedItem,
                  ...latest.current.filter((x) => x.id !== savedItem.id),
                ]),
              );
            }}
            key={epoch}
            draft={draft}
            update={(next) => {
              set(next);
              change(true);
            }}
          />
          <footer>
            Independent portfolio prototype · Email is sent only with Verify
            &amp; send
          </footer>
        </main>
      </div>
    </div>
  );
}
