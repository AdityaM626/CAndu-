# Revision Brief

**[Open the live app](https://candu-revision-brief.vercel.app/)** · [Try the invented WhatsApp conversation](https://candu-revision-brief.vercel.app/#sample-chat) · [Open your approval log](https://candu-revision-brief.vercel.app/approval-log)

Revision Brief helps agency teams turn English and Hinglish client feedback into a decision, an edit checklist and a record of the words behind each decision.

A client asks for a price correction and says “Baaki sab final hai, post kar do aaj.” Two weeks later, they dispute the caption. What did they approve? Which file did they see? Revision Brief puts the reply, the outstanding changes and the creative fingerprint together so the account manager can check.

## Try it in a minute

Use **Examples** for fixed answers without a Google account or an AI call. The invented conversation includes a sample image. Saving a record uses the live database.

1. Click **Try the dispute example**. In the Lumeya Skincare chat, download the sample image for the file check.
2. Keep **Priya Lumeya** selected. Tick only her **5 Dec, 9:48:30 AM** reply. The app preselects the studio’s preceding attachment, `cover.png`.
3. Click **Use selected messages**, then **Generate brief**. Expect **Approved with changes**, a price correction on slide 3 from ₹549 to ₹599, and a schedule note to publish today.
4. Click the evidence quote to highlight the original words. Compare the request about slide 3 with the caption’s “from ₹549” before drawing a conclusion about the caption.
5. Tick **I’ve reviewed the brief**, then click **Save approval record** and **View in approval log**.
6. Under **Check a file against this record**, choose the downloaded image. Try a different file to see the mismatch warning.

A matching fingerprint establishes that the bytes match the file selected for the record. It cannot establish who saw it, whether the right attachment was selected, or what the client intended.

## Bring your own feedback

Switch to **Live AI** to analyse custom text with Google Gemini. Only use content you have permission to share. Feedback is limited to 5,000 UTF-16 code units per brief.

| Source | How it works |
| --- | --- |
| Paste | Paste the reply, optionally add a client name, caption and creative, then generate. |
| WhatsApp export | Open a chat export as `.txt` or `.zip`, choose the client and tick their replies. The browser reads the export locally. Only selected reply text goes to Gemini. Confirm the suggested attachment, choose another or select **None**. |
| Gmail | The public demo requires a Google account on the OAuth test list. Choose manual search or enable automatic reading. Review the recipient and reply before clicking **Verify & send reply**, which immediately sends the email. |

**Automatic Gmail reading** checks up to 20 recent inbox threads from the last 14 days every minute while the session is active. Matching messages go to Gemini automatically. Short approvals such as “ok” are picked up automatically only in threads with an existing brief. The filter can miss messages, so manual search remains available. Scanning creates local drafts grouped by client under **Unread** and **Read**. It never sends mail or creates approval records.

**WhatsApp compatibility** has been tested with a Mac export. Android and iPhone formats are untested. If parsing fails, paste the relevant messages. The parser accepts up to 32 MiB of chat text and a 128 MiB ZIP. Individual creative files are limited to 25 MiB.

## Decisions and evidence

The app derives a decision from approvals, edits, questions and schedule notes. The five outcomes are **Approved**, **Approved with changes**, **Changes requested**, **Unclear** and **Unrelated message**. A component with an open edit or question stays unresolved. Informal approvals carry a warning. Schedule instructions appear separately.

The [extraction code](lib/gemini.ts) uses the [evidence matcher](lib/evidence.ts) to check quotes against the feedback. It allows canonical Unicode and whitespace differences, then restores the original source span. Unmatched quotes get up to two targeted retries. If only some items can be verified, the draft flags the others for human review and blocks recording and sending. If no evidence can be verified, generation fails. Even an exact quote can be misinterpreted. Check meaning, negations and missing requests before review.

## How it was tested

In the [development evaluation](eval-results/README.md), prompt 2.1.0 made 46 correct decisions out of 50 synthetic cases that we also used to adjust the instructions. It gave 0 false approvals across 31 non-approval cases.

Held-out check: 25 synthetic messages written separately with AI help, kept outside this repository and never used to adjust the instructions. Result on prompt 2.1.0: 22 of 25 correct decisions; 0 false approvals in 16 non-approval messages.

No real client messages have been tested in this evaluation.

## What gets saved

| Action | Storage and behaviour |
| --- | --- |
| **Save brief** | Stores an editable draft, feedback, checklist progress and reply in this browser’s local storage. Unsaved changes disappear on reload. |
| **Save approval record** | Writes a reviewed snapshot to Supabase, including the client, label, caption, reply, source, decision, evidence, model and prompt version. Message time stays as supplied. The server records the save time separately and hashes the label and caption together. |
| **Correct record** | Appends a linked replacement. The original remains visible. Filter the log by client or decision and export the filtered rows as CSV. |
| **Attach or check a file** | Computes SHA-256 in the browser. Only the file name, size and fingerprint are saved. Keep the original file yourself. |

**Workspace access is tied to your browser profile.** A private random workspace key lives in local storage. Anyone using that profile may have access. Clearing site data loses access to the log and local drafts. Deleting a local brief leaves its database records intact. The editor and approval log must use the same site and browser profile.

## Run locally

Tested with Node.js 20.20.2 and npm 10.8.2. The app uses Next.js 16, React 19, TypeScript and Zod.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Examples work without credentials. To enable integrations, copy [`.env.example`](.env.example) to `.env.local` if you do not already have one. Set the variables below and restart the server.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-only key for Live AI |
| `GEMINI_MODEL` | Optional model override, default `gemini-3.1-flash-lite` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Public Google OAuth web client ID for Gmail |
| `SUPABASE_URL` | Project URL used by the record routes |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server-only key for approval records |

- **Supabase** — Run [the SQL migration](supabase/migrations/001_approval_records.sql) once in a new project. Without the database settings, the editor still works but record saving is unavailable.
- **Gmail** — Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com), add OAuth test users and configure [a web client](https://console.cloud.google.com/auth/clients) with the exact JavaScript origin, including scheme and port. Request `gmail.readonly` and `gmail.send`. The browser keeps the access token in memory. Ending a session does not revoke the Google grant.
- **Deployment** — Configure each Vercel project and environment separately before building. Keep server keys out of Git and all `NEXT_PUBLIC_` variables. Production and preview use separate projects.

## Testing

[How it was tested](#how-it-was-tested) · [Full results and scoring definitions](eval-results/README.md)

### Run the checks locally

```sh
npm test
npm run typecheck
npm run build
```

For browser tests, install Google Chrome and start the app with a test client ID. Run these commands in separate terminals.

```sh
# Terminal 1
NEXT_PUBLIC_GOOGLE_CLIENT_ID=test.apps.googleusercontent.com npm run dev

# Terminal 2
GMAIL_TEST_URL=http://127.0.0.1:3000 npm run e2e
```

The browser suite simulates Gmail, Gemini and record storage. A real database save requires a separate integration check.

**Optional live evaluation** — `npm run eval:live` sends the evaluation inputs to Gemini and consumes quota. Set `HOLDOUT_FILE` to an external JSON case file to evaluate only those cases and print totals only. Keep private messages and real exports out of Git.

## How this was built

I worked with a mentor to prepare the written specifications and review each phase. Codex, an AI coding agent, wrote the code from those specifications, one phase at a time on a branch. I checked each phase on a preview link before it was merged. I ran the held-out evaluation myself, and Codex never had access to that file. I set the API keys and deployment settings myself.

## Prototype limits

- The public app has no sign-in. Each browser workspace can store 250 records including corrections.
- Rate limits are 30 brief requests and 10 record writes per IP per minute, enforced in memory per warm server instance. They are not deployment-wide quotas.
- A live WhatsApp number, account-based recovery and cloud storage for original creative files are not built.
