<picture><source media="(prefers-color-scheme: dark)" srcset="brand/decoder-horizontal-dark.svg"><img src="brand/decoder-horizontal-light.svg" alt="subtext" width="280"></picture>

Hear what they're asking. Say what you mean.

Subtext is an interview rehearsal app. The interviewer asks a question out loud, you answer out loud, and it grades the answer: a number up front, under the time limit, no inside-voice phrases ("sorry", "to be honest"), and you stop on your exit line. Three clean passes and an answer is yours. On the real call, Live shows one light (green, amber at 40 seconds, red at 60, STOP on an inside-voice phrase) and brings up the right answer card as each question lands.

## The technique

- **Answers.** An answer is 30 to 45 seconds: an opener with a number, two or three sentences, and an exit line that hands the turn back. The opener is the line Live shows on a call, so keep it to about 15 words. The Map marks any that run longer.
- **Decode.** Every question has a real question under it. "You've never run a team?" means "Can you run mine?" The answer goes to the real one.
- **Stories.** Each answer is backed by a job story: what was going on, what you did, what changed, and the minute you say out loud. "Tell me more" brings it up.
- **True lines.** A soft spot gets one pre-written true line, so honesty has a script.

## Screens

The sidebar has three groups. Interview:

- **Live** is for the real call, with the same layout as Drill on Easy, plus the rest of the answer and the story behind it. Each question gets one card, captioned as it's heard. Once you start answering, Live stays quiet until you pause, so your own answer can't start a new card. If a card lands on the wrong answer, the two buttons under the question swap it. New question (or N) tells Live they've asked something new. The light sits in a bar pinned to the bottom of the window, and Float puts it over the video call.
- **Hear the call** (on Live) is for headphones, or for better accuracy. You share the call's tab, and Live hears the interviewer directly instead of through your mic, so questions come only from them. A speech model transcribes their audio in your browser. Nothing is sent anywhere. The first time, the model (about 100 MB) downloads from Hugging Face, and the browser keeps it. Live asks once whether you use speakers or headphones.

Practice:

- **Drill** asks one question at a time and grades your answer. The question appears word by word as it's spoken. Easy then shows what they really mean and a hint (a few key phrases and the story they come from), Medium shows only what they mean, and Hard shows just the question. Go deeper drills the story behind the answer, and Mock five runs five in a row.

Prepare:

- **Map** shows every answer by cluster with its status.
- **Stories** is where you enter and edit your job stories.
- **Job** shows the job you're preparing for: the posting (a link, an uploaded file or the pasted text), your pay number, why-us, the kill question, your questions and rapport. It also lists your other jobs, so you can switch between them or add a new one.

## Your data stays in your browser

There's no backend, database or account. Google sign-in is optional and only for Load from a Google Sheet. Everything is kept in this browser's localStorage. Requisition files go in IndexedDB. In Settings, Your stuff, **Save to file** writes one JSON file with your pack, your progress and your settings (never your AI key). **Open** takes that file, a bare pack file, an older progress export, or a Google Sheet address. After any load the app says what came in, like "Loaded 38 stories and 2 jobs from your Sheet", and Settings shows where your pack came from. Clearing the browser's site data deletes everything, so save to a file to keep a copy.

## First run

A new visitor gets a two-step setup instead of the sample:

1. **Your stories.** Three ways in: open a Subtext file or your Google Sheet (that has your jobs too, so it's the only step), paste a resume and let AI draft stories you keep, fix or skip one at a time, or write them from scratch with no AI.
2. **The job.** Company and role, the posting (link, file or pasted text), and optionally your pay number, why-us and questions. With AI on, it drafts why-us, your questions and extra answers from the posting.

Then it lands on Drill with that job. Your pack starts with the sample's base answers (Me, Team, Craft and the rest) because they need a number to pass the rules. A banner says to rewrite each in your own words from the Map. With AI on, its **Draft them** button writes them from your stories instead, and keeps only the drafts that pass the rules. Proof that pointed at the sample's stories is dropped. **Try the sample first** skips setup. Settings has **Set up my own** to come back to it.

## Settings

Settings shows the everyday choices up top: Your stuff, Interviewer voice, On calls, and AI help. Time limits, Live colors, strict key phrases, the AI model, theme, and keyboard shortcuts sit under **Advanced**, with three resets: **Default settings** (settings only), **Reset progress** (pass counts for every job) and **Factory reset** (everything this site keeps in the browser: pack, progress, settings, AI connection, Sheet address, job files and the speech model, so it opens as on the first visit; your Google Sheet isn't touched). Every choice has a default, so you never have to set anything. **On calls** starts on Auto: once the mic is on, it reads your default audio output's name and treats headsets, AirPods, buds and Bluetooth as headphones, anything else as speakers. With headphones, Live suggests Hear the call.

Every save is checked against the content rules (`Core.merge` in `src/core.js`). Each opener needs a number. Every number a story says has to be in its record. Each interview needs three questions for the interviewer. A save that breaks a rule is refused, with the reason.

## Load from a Google Sheet

You can keep your pack in a private Google Sheet and load it in one click. The Sheet is the master. The app only reads it, so make changes in the Sheet and click Load again. Load replaces the pack in this browser, so edits made in the app are lost on the next Load.

In Settings, Your stuff (or first-run setup, I have stories), paste the Sheet's address and click **Load**. The app remembers the address in this browser. Load is the only thing that talks to Google. It signs you in with Google in the browser, asks for read-only access to your Sheets, reads the tabs, checks them against the content rules and saves the pack. No server is involved, and the sign-in lasts only until the page closes. Nothing contacts Google until you use the Google Sheet field. Then the app loads Google's sign-in script, so the sign-in window can open when you click Load.

### The Sheet layout

One tab per table, a header row, then one row per item. Column order doesn't matter, but tab and header names do.

| Tab | One row per | Columns |
|---|---|---|
| Settings | setting | key, value. Rows: about, exit, exitKey |
| Groups | answer group | id, name, icon, color, col |
| Answers | answer | posting, id, group, title, asks, real, opener, body, truth, exit, proof, keys, max, drill |
| Stories | story | id, title, say, Situation, Action, Result, Follow-up, Lesson |
| Postings | interview | id, name, company, role, about, notes, target, fallback, why opener, why body, kill, question 1, question 2, question 3, req url, req text |
| Rapport | person | posting, who, fact, use, src |
| Phrases | phrase | kind (followup, how or banned), text, label |

- **Lists** (asks, keys, notes) go one item per line inside the cell. Alt+Enter starts a new line.
- **proof** is story ids split by commas.
- **drill** is TRUE or FALSE. Blank means TRUE.
- **(none)** in a cell means deliberately empty, for example an answer with no exit line.
- **Answers with a posting.** A blank posting means the answer is used in every interview. With a posting id, a row that reuses a shared answer's id changes only the cells you fill for that interview. A new id adds an answer for that interview only.
- **Errors** name the tab and row, for example `Answers, row 7: ... needs a number`.

To start from a pack file instead of typing, run `node tools/pack-to-sheet.js my-pack.json out`. It writes one CSV per tab. Make a blank Google Sheet, then use File, Import, Upload once per CSV with "Insert new sheet(s)", and rename each tab to the CSV's name. With no pack file the tool writes a blank template with headers only.

### One-time Google setup for your own copy

The app needs an OAuth client ID for the address it runs at. The live site has one. To run your own copy:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project.
2. APIs and services, Library: enable the **Google Sheets API**.
3. OAuth consent screen: choose External and fill in the app name and your email. Under Data access, add the scope `.../auth/spreadsheets.readonly`. Under Audience, leave it in Testing and add yourself as a test user. Google shows an "unverified app" screen at sign-in, which is expected for a personal app in Testing.
4. Credentials, Create credentials, OAuth client ID: choose Web application. Under Authorized JavaScript origins add your site's address, for example `https://your-site.vercel.app` and `http://localhost:8000`. No redirect URIs are needed.
5. Put the client ID in `GOOGLE_CLIENT_ID` at the top of the Google Sheet section in `src/app.js`. A client ID isn't a secret. It only works from the addresses you listed.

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

The app works fully without AI. Turn it on in Settings, AI help, by signing in with OpenRouter (one click, no key to copy) or by pasting your own Anthropic, OpenAI or OpenRouter key. With it on:

- New interview drafts the bits for a job from the requisition, your resume and your stories.
- A story can be drafted from rough notes.
- After a graded answer, Coach gives one note and the follow-up they might ask, which you can answer.
- After a mock, a short read on where your answers are headed.

Settings shows the model in use, and each AI note says which model wrote it (on OpenRouter the default is Claude Sonnet 5.5, about 15 cents for a full setup and about a cent per coached answer, and you can type another model in Settings). "Coach every graded answer" in Settings, AI help, coaches each Drill answer without a click. A coach follow-up is graded only on time and inside-voice phrases. AI never runs in Live. (Hear the call's speech model runs in your browser and isn't part of this.) The first time each feature is used, the app shows the exact text it will send and asks first. The key stays only in that browser's localStorage, and the browser calls the provider directly. Anything that can read this site's storage can read the key, so set a spend limit on the provider's site. Export never includes the key. No key ever ships in this repo or on the server.

## Layout

- `index.html`: the page. It loads the pack, validates it and starts the app.
- `src/core.js`: pure logic (grading, routing, anchors, the pack rules, Sheet to pack and back). Runs in Node for the tests.
- `src/app.js`, `src/app.css`: the app.
- `src/hear-worker.js`: Hear the call's speech model, in a web worker. It loads the transformers.js library from jsDelivr, pinned to one version.
- `jgds-tokens.css`, `jgds-bundle.css`: the design system.
- `sample/pack.json`: the sample pack. A pack is `{content, stories, postings}`. `content` holds the exit line, clusters, follow-up phrases, inside-voice phrases and the base bits. `stories` holds one record per story ID. `postings` holds one entry per interview, with its overrides and extra bits.
- `tools/pack-to-sheet.js`: turns a pack file into one CSV per Sheet tab.
- `tests/core.test.js`: one assert per behavior the app depends on.

## License

Copyright 2026 Jeff Gomez. All rights reserved.
