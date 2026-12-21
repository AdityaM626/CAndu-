"use client";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { fingerprint, type Creative } from "../lib/creative";
export const privacy =
  "Up to 25 MiB. Files stay on this device for this session. Only the name, size and fingerprint are saved.";
export function Thumbnail({ file }: { file: File }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url && /\.(png|jpe?g|gif|webp|avif|bmp|heic)$/i.test(file.name) ? (
    <img
      width="88"
      height="64"
      style={{ objectFit: "contain", display: "block" }}
      alt={file.name}
      src={url}
    />
  ) : null;
}
export function CreativePanel({
  item,
  change,
}: {
  item?: Partial<Creative>;
  change?: (c?: Creative) => void;
}) {
  const [msg, set] = useState(""),
    seq = useRef(0);
  const [checked, show] = useState<{ name: string; match: boolean }>();
  const hash = item?.creative_sha256;
  async function read(f?: File) {
    if (!f) return;
    const id = ++seq.current;
    show(undefined);
    set("Checking file…");
    try {
      const value = await fingerprint(f);
      if (seq.current !== id) return;
      if (change) {
        change(value);
        set("");
      } else {
        set("");
        show({ name: f.name, match: value.creative_sha256 === hash });
      }
    } catch (e) {
      if (seq.current === id)
        set(e instanceof Error ? e.message : "Could not read this file.");
    }
  }
  return (
    <div className="creativeBox">
      <small className="fileLabel">Creative sent for approval</small>
      {hash ? (
        <>
          <div className="fileLine">
            <span title={item.creative_file_name}>
              {item.creative_file_name}
            </span>
            <span>{item.creative_size_bytes} bytes</span>
            <code title="SHA-256 fingerprint">{hash.slice(0, 12)}…</code>
          </div>
          <button
            type="button"
            className="link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(hash);
                set("Fingerprint copied");
              } catch {
                set(hash);
              }
            }}
          >
            Copy fingerprint
          </button>
          {change && (
            <button
              type="button"
              className="link"
              onClick={() => {
                seq.current++;
                change();
                set("");
              }}
            >
              Remove
            </button>
          )}
        </>
      ) : (
        <span>creative not attached</span>
      )}
      {(change || hash) && (
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void read(e.dataTransfer.files[0]);
          }}
        >
          {change
            ? "Attach the creative (optional)"
            : "Check a file against this record"}
          <input
            type="file"
            onChange={(e) => {
              void read(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <small>
            {change
              ? privacy
              : "Drop or choose a file up to 25 MiB. Checked on this device."}
          </small>
        </label>
      )}
      <div role="status">
        {msg}
        {checked && (
          <div
            className={
              checked.match ? "checkResult matches" : "checkResult mismatch"
            }
          >
            <b>
              {checked.match ? <CircleCheck /> : <TriangleAlert />}
              {checked.match
                ? "This file matches the record"
                : "This file does not match the record"}
            </b>
            {!checked.match && (
              <div>This is a different file from the one recorded.</div>
            )}
            <div>Checked file: {checked.name}</div>
          </div>
        )}
      </div>
    </div>
  );
}
