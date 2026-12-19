"use client";
import { useEffect, useState } from "react";
import {
  Layers,
  Plus,
  PanelLeft,
  FileText,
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
import { samples, type Draft } from "../lib/demo";
import Editor from "./editor";
const key = "revision-brief.history.v1";
const blank: Draft = { asset: "", feedback: "", live: false, done: [] };
function sample(i: number): Draft {
  const { name, feedback, brief } = samples[i];
  return { ...blank, asset: name, feedback, brief };
}
export default function Page() {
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
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(data)) throw Error();
      history(data);
    } catch {
      message("Local history unavailable.");
    }
  }, []);
  function persist(list: Draft[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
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
    set(next);
    change(false);
    restart(epoch + 1);
    menu(false);
  }
  function save() {
    const item = { ...draft, id: draft.id || crypto.randomUUID() };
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
        <fieldset disabled={busy}>
          <button className="primary new" onClick={() => open(blank)}>
            <Plus />
            New brief
          </button>
          <h3>Examples</h3>
          {samples.map((s, i) => {
            const Icon = [Clapperboard, Film, Sun][i];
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
          <h3>
            <History />
            Saved briefs
          </h3>
          {!saved.length && <p>Save a brief to revisit it here.</p>}
          {saved.map((x) => (
            <div className="row" key={x.id}>
              <button
                className={draft.id === x.id ? "active" : ""}
                onClick={() => open(x)}
              >
                <FileText />
                <span>{x.asset.trim() || "Untitled brief"}</span>
              </button>
              <button
                aria-label={"Delete " + x.asset}
                onClick={() => remove(x.id!)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </fieldset>
        <p className="foot">
          <Monitor />
          Saved only in this browser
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
            {["Mock mode", "Gemini"].map((name, i) => (
              <button
                disabled={busy}
                key={name}
                aria-pressed={draft.live === !!i}
                onClick={() => {
                  if (draft.live !== !!i)
                    open({
                      ...blank,
                      asset: draft.asset,
                      feedback: draft.feedback,
                      live: !!i,
                    });
                }}
              >
                {i ? <Sparkles /> : <FlaskConical />}
                {name}
              </button>
            ))}
          </div>
          <button aria-label="Toggle theme" onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        <main>
          <div className="row heading">
            <div>
              <h1>{draft.asset.trim() || "New brief"}</h1>
              <p>
                {draft.live
                  ? "Gemini workspace"
                  : samples.some((x) => x.feedback === draft.feedback)
                    ? "Mock example"
                    : "Mock workspace"}{" "}
                ·{" "}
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
          {notice && <p role="alert">{notice}</p>}
          <Editor
            busy={busy}
            wait={wait}
            key={epoch}
            draft={draft}
            update={(next) => {
              set(next);
              change(true);
            }}
          />
          <footer>
            Independent portfolio prototype · Nothing is sent to clients
          </footer>
        </main>
      </div>
    </div>
  );
}
