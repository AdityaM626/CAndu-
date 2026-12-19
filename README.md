# Revision Brief

Independent portfolio prototype for agency account managers. No affiliation or integration with Nudgee. Unsaved changes disappear on reload. Save brief stores the original feedback, checklist, progress and reply in localStorage on this browser. Anyone with access to this browser profile can read them. Use the trash icon beside a saved brief to delete it. The current editor stays open until you switch briefs or reload. It has no database, accounts, publishing or messaging.

## Run locally

Tested with Node 20.20.2 and npm 10.8.2. From the project folder run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Mock mode needs no key. It compares the feedback with three fixed examples and returns a hand-written result locally. Changing even one character requires Gemini. The optional label can change freely.

For custom feedback, stop the server and run this once if you have no existing local env file.

```sh
cp .env.example .env.local
```

Fill GEMINI_API_KEY in .env.local, optionally change GEMINI_MODEL (default gemini-3.1-flash-lite), and restart with `npm run dev`. Select Gemini and generate. This sends feedback to Google, so use only content you can share. The asset label stays in the browser. Provider calls can consume quota. Keep the unauthenticated server on loopback.

## 60-second demo

- **0–10s** Start on Launch reel. Click Load example and Generate brief to repeat the mock extraction.
- **10–20s** Click the ₹999 quote to highlight its exact source. Explain why “premium” is a question.
- **20–35s** Edit the logo task, mark it complete and check the progress bar. Review and copy the brief.
- **35–50s** Draft a client reply, edit it and review it separately. Copy the message and save the brief locally.
- **50–60s** Open Product teaser. Show how contradictory voiceover instructions become one flagged question. Reopen the saved brief to show restored progress.

## Architecture

- `app/page.tsx` owns mode, sidebar, theme and local history. Saving an existing brief updates its snapshot. Reopening requires fresh review.
- `app/editor.tsx` manages checklist edits, quote selection, progress, reply drafts and separate clipboard reviews. Changing feedback or mode clears results. Regenerating replaces edits.
- `lib/demo.ts` holds mock fixtures and a local reply template. Refresh rebuilds a reply from current items after confirmation. No model call is needed for replies.
- `app/api/brief/route.ts` accepts POST JSON with one feedback string, bounded to 5,000 UTF-16 units and 32,000 body bytes. Mock never calls it.
- `lib/gemini.ts` keeps the key server-side, separates instructions from untrusted feedback, and calls [Google generateContent](https://ai.google.dev/api/generate-content) using responseMimeType and responseJsonSchema. Zod supplies the JSON schema and parses the result. Each quote must be an exact substring. Each question carries a conflict boolean for incompatible requests within the same input. The model classifies conflicts, so a human still needs to check them. Errors including a 30-second timeout stop generation. There is no mock fallback. Application code does not log feedback or keys.

## Verification

```sh
npm test
npm run typecheck
npm run build
```

To serve the production build locally, stop the dev server and use `npm start`. For browser tests keep the app running on port 3000 and run `npm run e2e` in another terminal with Google Chrome installed.

At handoff all 12 offline tests, strict type checking and the production build passed. Three headless Chrome tests passed at 390 and 1280 px, covering the mock walkthrough, clipboard contents, review reset custom input warning, source selection, progress, conflicts, reply editing, saving, reopening and deletion. Provider tests inject stub responses. Live Gemini remains unverified without a key.

With a configured .env.local, `npm run eval:live` independently sends the eight synthetic cases in `tests/cases.ts` to Google. It prints suggestions for inspection and exits nonzero on failures. Each expected pattern consumes one suggestion. Missing matches, extras and selected invented details fail. Inspect paraphrases manually because patterns can reject valid wording or miss errors within an otherwise correct item.

## Founder conversation

Explain how a manager can catch both a missed ask and an invented instruction by comparing the draft with the original. A matching quote proves the words occurred, even if the model reversed a negation or misunderstood the context. Prompt instructions reduce risk but cannot guarantee accuracy. The manager checks meaning and completeness before copying. To evaluate value in a pilot, compare time to a reviewed brief, missed requests and unsupported additions against manual preparation.
