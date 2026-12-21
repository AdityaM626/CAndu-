export const scope = "https://www.googleapis.com/auth/gmail.readonly";
export type Thread = { id: string; snippet?: string };
type Part = {
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string };
  parts?: Part[];
};
export type Message = {
  internalDate?: string;
  id: string;
  labelIds?: string[];
  payload: Part;
};

export async function gmail<T>(token: string, path: string): Promise<T> {
  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/threads" + path,
    {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Reconnect Gmail to continue."
        : response.status === 403
          ? "Check Gmail API access and read permission."
          : "Gmail is unavailable. Try again.",
    );
  return response.json();
}

export function header(part: Part, name: string) {
  return part.headers?.find((h) => h.name.toLowerCase() === name)?.value || "";
}

function extract(part: Part, format: string): string {
  if (
    part.filename ||
    /^attachment/i.test(header(part, "content-disposition")) ||
    part.mimeType === "message/rfc822"
  )
    return "";
  if (part.parts)
    return part.parts
      .map((p) => extract(p, format))
      .filter(Boolean)
      .join("\n");
  if (part.mimeType !== format || !part.body?.data) return "";
  const bytes = atob(part.body.data.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder()
    .decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)))
    .trim();
}
export function body(part: Part) {
  const plain = extract(part, "text/plain");
  if (plain) return plain;
  // Template contents stay inert. Never mount email markup or load remote images.
  const template = document.createElement("template");
  template.innerHTML = extract(part, "text/html");
  template.content
    .querySelectorAll("script,style,head,noscript,template,[hidden]")
    .forEach((el) => el.remove());
  template.content
    .querySelectorAll("br,p,div,li,tr,td,th,h1,h2,h3,h4,h5,h6")
    .forEach((el) => {
      if (el.tagName !== "BR" && el.previousSibling?.textContent?.trim())
        el.before("\n");
      el.after("\n");
    });
  return template.content.textContent?.trim() || "";
}

export type Match = {
  mail?: Origin;
  id: string;
  subject: string;
  from: string;
  text: string;
  date: number;
  time?: string;
};
export function gmailTime(m: Message) {
  // internalDate is a delivery timestamp, not the sender's displayed time.
  return header(m.payload, "date") || undefined;
}
export function feedbackMessage(
  m: Message & { internalDate?: string },
  knownThread = false,
): Match | undefined {
  const labels = m.labelIds || [];
  if (
    !labels.includes("INBOX") ||
    labels.some((l) =>
      [
        "SENT",
        "DRAFT",
        "SPAM",
        "TRASH",
        "CATEGORY_PROMOTIONS",
        "CATEGORY_SOCIAL",
      ].includes(l),
    )
  )
    return;
  const from = header(m.payload, "from"),
    subject = header(m.payload, "subject");
  if (
    !from ||
    /no[._-]?reply|do[._-]?not[._-]?reply|notifications?@/i.test(from) ||
    header(m.payload, "list-unsubscribe") ||
    /bulk|list/i.test(header(m.payload, "precedence")) ||
    /^auto-/i.test(header(m.payload, "auto-submitted"))
  )
    return;
  const text = body(m.payload)
    .split(/^\s*(?:On .+ wrote:|-----Original Message-----|>)/im)[0]
    .trim();
  if (!text) return;
  // Approval-like snippets have no reliable content context in a new thread.
  const positive =
    /👍|\b(approved|approve|go ahead|post kar do|final hai|looks good|nice|ok(?:ay)?|theek hai|sahi hai)\b/i.test(
      text,
    );
  const request =
    /\b(feedback|revisions?|edits?|changes?|replace|remove|adjust|update|revise|increase|decrease|resize|shorten|tweak|modify|corrections?|bada|chh?ota|hata|karo|badal|daalo|chahiye|mat karna|do not post|don't post)\b|\b(please|could you|can you)\s+(make|add|use|move|keep|cut|fix|swap|try)\b/i.test(
      text,
    );
  if (positive && text.length <= 100 && !knownThread) return;
  if (
    !knownThread &&
    !request &&
    !/\b(creatives?|caption|reel|schedule)\b/i.test(text)
  )
    return;
  return {
    id: m.id,
    subject,
    from,
    text,
    time: gmailTime(m),
    date: Number(m.internalDate) || 0,
  };
}

export async function scanInbox(
  token: string,
  cache: Map<string, Match[]>,
  active: () => boolean,
  knownThread: (id: string) => boolean,
) {
  const q =
    "in:inbox newer_than:14d -from:me -category:promotions -category:social -category:forums";
  const { threads = [] } = await gmail<{
    threads?: (Thread & { historyId?: string })[];
  }>(token, "?maxResults=20&q=" + encodeURIComponent(q));
  const results: Match[] = [];
  const next = new Map<string, Match[]>();
  for (let i = 0; i < threads.length && active(); i += 4) {
    await Promise.all(
      threads.slice(i, i + 4).map(async (t) => {
        const known = knownThread(t.id);
        const key = t.id + ":" + t.historyId + ":" + known;
        let items = t.historyId ? cache.get(key) : undefined;
        if (!items) {
          const data = await gmail<{
            messages: (Message & { internalDate?: string })[];
          }>(token, "/" + encodeURIComponent(t.id) + "?format=full");
          items = data.messages
            .filter(
              (m) =>
                !m.internalDate ||
                Number(m.internalDate) > Date.now() - 14 * 86400000,
            )
            .map((m) => {
              const match = feedbackMessage(m, known);
              if (match) match.mail = origin(m, t.id);
              return match;
            })
            .filter((m): m is Match => !!m);
        }
        next.set(key, items);
        results.push(...items);
      }),
    );
  }
  return { cache: next, items: results.sort((a, b) => b.date - a.date) };
}

export const sendScope = "https://www.googleapis.com/auth/gmail.send";
export type Origin = {
  id: string;
  thread: string;
  subject: string;
  name: string;
  address: string;
  reference: string;
};
export function origin(m: Message, thread: string): Origin | undefined {
  const from = header(m.payload, "from").trim();
  const parsed = from.match(/^(?:([^<>]*)<([^<>]+)>|([^<>]+))$/);
  const address = parsed?.[2] || parsed?.[3] || "";
  if (
    !/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address) ||
    m.labelIds?.includes("SENT")
  )
    return;
  const name =
    parsed?.[1]?.replace(/^"|"$/g, "").trim() || address.split("@")[0];
  return {
    id: m.id,
    thread,
    subject: header(m.payload, "subject"),
    name,
    address,
    reference: header(m.payload, "message-id"),
  };
}
function encode(text: string) {
  return btoa(
    Array.from(new TextEncoder().encode(text), (b) =>
      String.fromCharCode(b),
    ).join(""),
  );
}
export async function sendReply(token: string, mail: Origin, text: string) {
  const { messages } = await gmail<{ messages: Message[] }>(
    token,
    "/" + encodeURIComponent(mail.thread) + "?format=metadata",
  );
  const source = messages.find((m) => m.id === mail.id);
  const target = source && origin(source, mail.thread);
  if (
    !target ||
    target.address !== mail.address ||
    target.reference !== mail.reference ||
    !/^<[^<>\s]+>$/.test(target.reference)
  )
    throw Error(
      "Cannot verify this message. Reconnect the original Gmail account or copy the reply.",
    );
  const subject = target.subject.replace(/[\r\n]/g, " ");
  const raw = [
    "To: " + target.address,
    "Subject: " +
      (
        Array.from(/^re:/i.test(subject) ? subject : "Re: " + subject)
          .join("")
          .match(/.{1,10}/gu) || []
      )
        .map((s) => "=?UTF-8?B?" + encode(s) + "?=")
        .join("\r\n "),
    "In-Reply-To: " + target.reference,
    "References: " + target.reference,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encode(text)
      .match(/.{1,76}/g)
      ?.join("\r\n"),
  ].join("\r\n");
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        threadId: mail.thread,
        raw: encode(raw)
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, ""),
      }),
    },
  );
  if (!res.ok)
    throw Error(
      res.status === 403 || res.status === 401
        ? "Reconnect Gmail and grant send access."
        : "Send unconfirmed. Check Sent before retrying.",
    );
}
