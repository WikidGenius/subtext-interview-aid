<picture><source media="(prefers-color-scheme: dark)" srcset="brand/decoder-horizontal-dark.svg"><img src="brand/decoder-horizontal-light.svg" alt="subtext" width="280"></picture>

Hear what they're asking. Say what you mean.

Subtext is an interview rehearsal app. The interviewer asks a question out loud, you answer out loud, and it grades the answer: a number up front, under the time limit, no inside-voice phrases ("sorry", "to be honest"), and you stop on your exit line. Three clean passes and an answer is yours. On the real call, Live shows one light (green, amber at 40 seconds, red at 60, STOP on an inside-voice phrase) and brings up the right answer card as each question lands.

## The technique

- **Answers.** An answer is 30 to 45 seconds: an opener with a number, two or three sentences, and an exit line that hands the turn back.
- **Decode.** Every question has a real question under it. "You've never run a team?" means "Can you run mine?" The answer goes to the real one.
- **Stories.** Each answer is backed by a job story: what was going on, what you did, what changed, and the minute you say out loud. "Tell me more" brings it up.
- **True lines.** A soft spot gets one pre-written true line, so honesty has a script.

## Screens

The sidebar has two groups. Practice:

- **Drill** asks one question at a time and grades your answer. The question appears word by word as it's spoken. Easy then shows what they really mean and a hint (a few key phrases and the story they come from), Medium shows only what they mean, and Hard shows just the question. Go deeper drills the story behind the answer, and Mock five runs five in a row.
- **Live** is for the call, with the same layout as Drill on Easy, plus the rest of the answer and the story behind it. Each question gets one card, captioned as it's heard. Once you start answering, Live stays quiet until you pause, so your own answer can't start a new card. If a card lands on the wrong answer, the two buttons under the question swap it. New question (or N) tells Live they've asked something new. The light sits in a bar pinned to the bottom of the window, and Float puts it over the video call.
- **Hear the call** (on Live) is for headphones, or for better accuracy. You share the call's tab, and Live hears the interviewer directly instead of through your mic, so questions come only from them. A speech model transcribes their audio in your browser. Nothing is sent anywhere. The first time, the model (about 100 MB) downloads from Hugging Face, and the browser keeps it. Live asks once whether you use speakers or headphones.

Prepare:

- **Map** shows every answer by cluster with its status.
- **Stories** is where you enter and edit your job stories.
- **Job** shows the job you're preparing for: the posting (a link, an uploaded file or the pasted text), your pay number, why-us, the kill question, your questions and rapport. It also lists your other jobs, so you can switch between them or add a new one.

## Your data stays in your browser

There's no backend, database or account. The app starts on a sample pack for a made-up person (Sam Rivera, invented numbers). Your first edit saves your own copy in this browser's localStorage. Requisition files go in IndexedDB. Settings exports your pack, or your pack plus your progress, as a JSON file, and imports either one back. Clearing the browser's site data deletes everything, so export to keep a copy.

Every save is checked against the content rules (`Core.merge` in `src/core.js`). Each opener needs a number. Every number a story says has to be in its record. Each interview needs three questions for the interviewer. A save that breaks a rule is refused, with the reason.

## Browser support

- **Speech recognition** uses the Web Speech API: Chrome and Edge on desktop and Android. Safari's support is partial, and Firefox has none. The app says so when it can't listen.
- **The microphone** works only over HTTPS or on localhost. A blocked mic shows how to allow it.
- **Hear the call** needs Chrome or Edge on a computer. Tab audio sharing and the speech model (WebGPU, or WebAssembly where there's no WebGPU) aren't available on phones.
- **Voices** come from the browser. Edge on Windows has the best ones.

## Run it locally

No build step. Serve the folder over HTTP (opening `index.html` as a file won't load the sample pack):

```bash
python -m http.server 8000
```

Then open http://localhost:8000. Tests (Node 18 or later): `node tests/core.test.js`.

## Deploy

It's a static site. Push to GitHub, then import the repo into Vercel with the defaults (framework: Other, no build command, output directory: the root). No environment variables are needed. See `.env.example`.

## Optional AI

The app works fully without AI. Turn it on in Settings, AI, by signing in with OpenRouter (one click, no key to copy) or by pasting your own Anthropic, OpenAI or OpenRouter key. With it on:

- New interview drafts the bits for a job from the requisition, your resume and your stories.
- A story can be drafted from rough notes.
- After a graded answer, Coach gives one note and the follow-up they might ask, which you can answer.
- After a mock, a short read on where your answers are headed.

AI never runs in Live. (Hear the call's speech model runs in your browser and isn't part of this.) The first time each feature is used, the app shows the exact text it will send and asks first. The key stays only in that browser's localStorage, and the browser calls the provider directly. Anything that can read this site's storage can read the key, so set a spend limit on the provider's site. Export never includes the key. No key ever ships in this repo or on the server.

## Layout

- `index.html`: the page. It loads the pack, validates it and starts the app.
- `src/core.js`: pure logic (grading, routing, anchors, the pack rules). Runs in Node for the tests.
- `src/app.js`, `src/app.css`: the app.
- `src/hear-worker.js`: Hear the call's speech model, in a web worker. It loads the transformers.js library from jsDelivr, pinned to one version.
- `jgds-tokens.css`, `jgds-bundle.css`: the design system.
- `sample/pack.json`: the sample pack. A pack is `{content, stories, postings}`. `content` holds the exit line, clusters, follow-up phrases, inside-voice phrases and the base bits. `stories` holds one record per story ID. `postings` holds one entry per interview, with its overrides and extra bits.
- `tests/core.test.js`: one assert per behavior the app depends on.

## License

Copyright 2026 Jeff Gomez. All rights reserved.
