# AGENTS.md

How to pick Subtext up from this repo alone.

## What it is

Subtext is an interview rehearsal app. A person drills short spoken answers ("answers") to the questions an interviewer is likely to ask, gets graded on each one, and uses Live during the real call to see the right answer for the question just asked. The content is a **pack**: `{content, stories, postings}`. The repo ships only a made-up sample pack (`sample/pack.json`). The README covers the screens, the technique and the pack rules.

It's a static site with no build step and no backend: plain HTML, CSS and JavaScript.

- `index.html` loads the pack (the user's from localStorage, else the sample), validates it with `Core.merge` and starts `src/app.js`.
- `src/core.js` is the pure logic: grading, routing, the pack rules, Sheet to pack and back. It runs in the browser and in Node.
- `src/app.js` and `src/app.css` are the UI. `src/hear-worker.js` runs the in-browser speech model for Hear the call.
- `tools/pack-to-sheet.js` turns a pack file into one CSV per Google Sheet tab.

## Run and test

```bash
python -m http.server 8000        # then open http://localhost:8000
node tests/core.test.js           # Node 18+, prints "core tests: N passed"
node tools/replay.js sample/pack.json sample/call.txt   # scores Live's card logic on a made-up call
```

`node --test` doesn't work here: the test file is a plain script with its own runner. Run the tests after any change to `src/core.js` or the sample pack.

## Deploy

Vercel, linked to this GitHub repo. Every push to `main` deploys production at https://subtext-interview-aid.vercel.app. Settings: framework Other, no build command, output directory the repo root, no environment variables. Push to `main` only when the owner says so.

## Rules

- **A user's own pack never enters the repo, a deploy, or any shared place.** Packs hold real stories, pay targets and job postings. Only `sample/pack.json` ships. `.gitignore` blocks `*-pack.json`, `*.pack.json`, `pack.local.json`, `content/` and `sheet-csv/`. Test with the sample pack. Never commit a real one, even briefly.
- **The app sends nothing anywhere unless the user turns it on.** User data stays in the browser (localStorage keys start `rh.`, requisition files in IndexedDB "subtext"). Only these reach out, and only after the user acts: AI (Settings, AI help, the user's own key, and the browser asks first), Load from a Google Sheet (Google sign-in, read only), Hear the call (it downloads the speech model from jsDelivr and Hugging Face), and opening a PDF (it downloads the pdf.js reader from jsDelivr, and the file itself stays in the browser).
- **The Google Sheet is read only.** There's no write-back yet. The OAuth client ID in `src/app.js` (`GOOGLE_CLIENT_ID`) is public by design and only works from the addresses listed in its Google Cloud client.
- **Writing style for user-facing text:** plain words, no em dashes, no semicolons. In the UI the unit is an "answer", not a "bit". Code still says `bits` internally.
- **Brand:** the "Decoder" mark. Colors: Ink `#15171C`, Paper `#F5F3EE`, Signal `#EE5019`. Bricolage Grotesque 800 for display type. Ugh, the character, faces the content: mirrored when he sits on the right.

## Open

- **Live's card logic** (`Core.tracker`) is phrase lists, tuned on one real recruiter call and one made-up call. Score any change with `tools/replay.js` before and after. Real call transcripts stay out of the repo. A need ("we're looking for somebody who") only cues a card in the first 150 words of their turn, so a long pitch about the role stays quiet. When two cards land within 12 seconds, Live keeps the first up and queues the second in the row (`live.add`). The card and the Float window still have the old look.
- **Google client ID** is set for the live site and localhost:8765. Another address needs its own origin added in the Google Cloud client, or its own client ID.
- **Hear the call** has only been tested on recorded audio, not on a real call. Tab audio capture and Picture-in-Picture need a real check.
- **First-run setup** (`onboarding()` in `src/app.js`) builds a pack with `Core.freshPack`: the sample's base answers marked `starter`, the person's stories and one job. The starter banner asks them to rewrite the base answers, or with AI on, drafts them from their stories (`draftBase`, `Core.applyDrafts`). With AI on, setup reads the resume and the posting from PDF, Word or text (`fileText`), takes the company and role from the posting, and drafts the base answers before it saves. A base answer no story supports keeps the sample's words and is flagged `starter` on the answer, which keeps it out of Drill and Live until it's edited. Run once end to end on a real resume, posting and OpenRouter (December 2026). `openrouter/auto` picked a small model and the base answers it wrote were thin, so the OpenRouter default is now pinned to `anthropic/claude-sonnet-5.5` (`AI_MODEL`). The pinned model hasn't been run on a real setup yet.
- **On calls, Auto** reads the default output device name (`Core.isHeadphones`). Device names only appear after mic permission, so before that it assumes speakers.
- **Rounds** (`ROUNDS` in `src/app.js`): each job has a round (recruiter screen, hiring manager, panel, executive) that sets a line of advice and which people show before the call. Add from a LinkedIn PDF (`addWho`) reads a saved profile into rapport rows, with AI for talking points. The round doesn't change Live's card logic or the Drill order yet, and the AI path has run once on a real profile.
- **After-call review** (`Core.review`, `live.review` in `src/app.js`): when Live stops, an answer that came up and got no reply, lost a key phrase from its opener, or landed under half its key phrases is saved per job (`rh.<job>.review`). Drill asks those first and a clean pass clears each one. Only tried with made-up turns in the browser, not after a real call.
- **Sheet write-back** (saving app edits to the Sheet) isn't built. Today, edits made in the app are replaced on the next Load.
