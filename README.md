# Revision Brief

Independent portfolio prototype for agency account managers. No affiliation or integration with Nudgee. Unsaved changes disappear on reload. Save brief stores the original feedback, checklist, progress and reply in localStorage on this browser. Anyone with access to this browser profile can read them. Use the trash icon beside a saved brief to delete it. The current editor stays open until you switch briefs or reload. Gmail replies require explicit verification and sending.

## Run locally

Tested with Node 20.20.2 and npm 10.8.2. From the project folder run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Mock mode needs no key. It compares the feedback with fixed examples for each verdict and returns a hand-written result locally. Changing even one character requires Gemini. The optional label can change freely.

For custom feedback, stop the server and run this once if you have no existing local env file.

```sh
cp .env.example .env.local
```

Fill GEMINI_API_KEY in .env.local, optionally change GEMINI_MODEL (default gemini-3.1-flash-lite), and restart with `npm run dev`. Select Gemini and generate. This sends feedback to Google, so use only content you can share. The label is excluded from the Gemini request. An optional confirmation email can include the label. Provider calls can consume quota. Keep the unauthenticated server on loopback.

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

At the original v1 handoff all 12 offline tests, strict type checking and the production build passed. Three headless Chrome tests passed at 390 and 1280 px, covering the mock walkthrough, clipboard contents, review reset custom input warning, source selection, progress, conflicts, reply editing, saving, reopening and deletion. Provider tests inject stub responses. Live evaluation requires a key.

With a configured .env.local, `npm run eval:live` independently sends the cases in `tests/cases.ts` to Google. It prints suggestions for inspection and exits nonzero on failures. Each expected pattern consumes one suggestion. Missing matches, extras and selected invented details fail. Inspect paraphrases manually because patterns can reject valid wording or miss errors within an otherwise correct item.

## Founder conversation

Explain how a manager can catch both a missed ask and an invented instruction by comparing the draft with the original. A matching quote proves the words occurred, even if the model reversed a negation or misunderstood the context. Prompt instructions reduce risk but cannot guarantee accuracy. The manager checks meaning and completeness before copying. To evaluate value in a pilot, compare time to a reviewed brief, missed requests and unsupported additions against manual preparation.

## Optional Gmail import

1. Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) in your Google Cloud project. Configure Google Auth Platform branding and audience, add your test users, and request https://www.googleapis.com/auth/gmail.readonly and https://www.googleapis.com/auth/gmail.send under Data Access.
2. Create a [Web application OAuth client](https://console.cloud.google.com/auth/clients) with authorized JavaScript origins `http://127.0.0.1:3000` and `https://candu-revision-brief.vercel.app`. Use the public client ID only.
3. Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env.local and Vercel Production. Restart dev or rebuild the deployment.
4. Choose Import from Gmail, then connect. Automatic reading checks up to 20 recent inbox threads from the last 14 days every minute during the browser session. English and Hinglish keywords suggest likely requests and may miss or misclassify mail. Matching message bodies of up to 5,000 characters go to Gemini automatically. Short approval replies require an existing brief in the thread for automatic import. Briefs with a verdict other than `none` are saved locally under the sender name and subject. The first result opens in an untouched editor. Verify & send reply immediately sends the displayed text to the original From address in the Gmail thread. The review checkboxes alone never send mail. Pause scanning or use Manual search to select specific messages. Import replaces the editor. Remove irrelevant quotes and signatures before generating. Keep the feedback under 5,001 characters.

The browser keeps the access token in memory and clears it on Disconnect or page reload. Ending the session does not revoke the Google grant. The Gmail permission allows reading the whole mailbox. Only use email content you can share with Gemini. Review [restricted scope requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) before public rollout.

For the simulated browser test, start dev with NEXT_PUBLIC_GOOGLE_CLIENT_ID=test.apps.googleusercontent.com and run
`GMAIL_TEST_URL=http://127.0.0.1:3000 npx playwright test e2e/gmail.spec.ts`.
