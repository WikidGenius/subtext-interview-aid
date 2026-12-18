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
```

`node --test` doesn't work here: the test file is a plain script with its own runner. Run the tests after any change to `src/core.js` or the sample pack.

## Deploy

Vercel, linked to this GitHub repo. Every push to `main` deploys production at https://subtext-interview-aid.vercel.app. Settings: framework Other, no build command, output directory the repo root, no environment variables. Push to `main` only when the owner says so.

## Rules

- **A user's own pack never enters the repo, a deploy, or any shared place.** Packs hold real stories, pay targets and job postings. Only `sample/pack.json` ships. `.gitignore` blocks `*-pack.json`, `*.pack.json`, `pack.local.json`, `content/` and `sheet-csv/`. Test with the sample pack. Never commit a real one, even briefly.
- **The app sends nothing anywhere unless the user turns it on.** User data stays in the browser (localStorage keys start `rh.`, requisition files in IndexedDB "subtext"). Only these reach out, and only after the user acts: AI (Settings, AI, the user's own key, and the browser asks first), Load from a Google Sheet (Google sign-in, read only), and Hear the call (it downloads the speech model from jsDelivr and Hugging Face).
- **The Google Sheet is read only.** There's no write-back yet. The OAuth client ID in `src/app.js` (`GOOGLE_CLIENT_ID`) is public by design and only works from the addresses listed in its Google Cloud client.
- **Writing style for user-facing text:** plain words, no em dashes, no semicolons. In the UI the unit is an "answer", not a "bit". Code still says `bits` internally.
- **Brand:** the "Decoder" mark. Colors: Ink `#15171C`, Paper `#F5F3EE`, Signal `#EE5019`. Bricolage Grotesque 800 for display type. Ugh, the character, faces the content: mirrored when he sits on the right.

## Open

- **Google client ID.** `GOOGLE_CLIENT_ID` in `src/app.js` stays empty until the owner creates the OAuth client (README, Load from a Google Sheet). Until then Load says so.
- **Hear the call** has only been tested on recorded audio, not on a real call. Tab audio capture and Picture-in-Picture need a real check.
- **Sheet write-back** (saving app edits to the Sheet) isn't built. Today, edits made in the app are replaced on the next Load.
