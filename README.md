# Sub_text

Hear what they're asking. Say what you mean.

Subtext is an interview rehearsal app. The interviewer asks a question out loud, you answer out loud, and it grades the answer: a number up front, under the time limit, no inside-voice phrases ("sorry", "to be honest"), and you stop on your exit line. Three clean passes and an answer is yours. On the real call, Live shows one light (green, amber at 40 seconds, red at 60, STOP on an inside-voice phrase) and brings up the right answer card as each question lands.

## The technique

- **Bits.** An answer is 30 to 45 seconds: an opener with a number, two or three sentences, and an exit line that hands the turn back.
- **Decode.** Every question has a real question under it. "You've never run a team?" means "Can you run mine?" The bit answers the real one.
- **Stories.** Each bit is backed by a job story: what was going on, what you did, what changed, and the minute you say out loud. "Tell me more" brings it up.
- **True lines.** A soft spot gets one pre-written true line, so honesty has a script.

## Screens

**Drill** asks and grades one bit at a time. Go deeper drills the story behind it, and Mock five runs five in a row. **Map** shows every bit by cluster with its status. **Live** is for the call, and Float puts the light over the video call. **Stories** is where you enter and edit your job stories. **Interviews** (sidebar) holds one entry per job, each with its requisition (a link, an uploaded file or the pasted text).

## Your data stays in your browser

There's no backend, database or account. The app starts on a sample pack for a made-up person (Sam Rivera, invented numbers). Your first edit saves your own copy in this browser's localStorage. Requisition files go in IndexedDB. Settings exports your pack, or your pack plus your progress, as a JSON file, and imports either one back. Clearing the browser's site data deletes everything, so export to keep a copy.

Every save is checked against the content rules (`Core.merge` in `src/core.js`). Each opener needs a number. Every number a story says has to be in its record. Each interview needs three questions for the interviewer. A save that breaks a rule is refused, with the reason.

## Browser support

- **Speech recognition** uses the Web Speech API: Chrome and Edge on desktop and Android. Safari's support is partial, and Firefox has none. The app says so when it can't listen.
- **The microphone** works only over HTTPS or on localhost. A blocked mic shows how to allow it.
- **Voices** come from the browser. Edge on Windows has the best ones.

## Run it locally

No build step. Serve the folder over HTTP (opening `index.html` as a file won't load the sample pack):

```bash
python -m http.server 8000
```

Then open http://localhost:8000. Tests (Node 18 or later): `node tests/core.test.js`.

## Deploy

It's a static site. Push to GitHub, then import the repo into Vercel with the defaults (framework: Other, no build command, output directory: the root). No environment variables are needed. See `.env.example`.

## The optional model draft

New interview can ask a model to draft the bits for a job from the requisition text, your resume and your stories. The user brings their own Anthropic or OpenAI key. The key is kept only in that browser, and the browser calls the provider directly when the user presses Draft. Nothing is sent before that. No key ever ships in this repo or on the server.

## Layout

- `index.html`: the page. It loads the pack, validates it and starts the app.
- `src/core.js`: pure logic (grading, routing, anchors, the pack rules). Runs in Node for the tests.
- `src/app.js`, `src/app.css`: the app.
- `jgds-tokens.css`, `jgds-bundle.css`: the design system.
- `sample/pack.json`: the sample pack. A pack is `{content, stories, postings}`. `content` holds the exit line, clusters, follow-up phrases, inside-voice phrases and the base bits. `stories` holds one record per story ID. `postings` holds one entry per interview, with its overrides and extra bits.
- `tests/core.test.js`: one assert per behavior the app depends on.

## License

Copyright 2026 Jeff Gomez. All rights reserved.
