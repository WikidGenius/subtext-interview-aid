// DATA is the merged pack (Core.merge), PACK the raw pack it came from. index.html loads both before this file.
const DATA = window.DATA, PACK = window.PACK;
// The real call first, then practice, then the prep that feeds both. sub is the one line under each page title that says what the page is for.
const TABS = [
  { id: "Live", icon: "sensors", group: "Interview", sub: "For the real call. Press Start when it connects. Each question that lands brings up its answer." },
  { id: "Drill", icon: "mic", group: "Practice", sub: "The interviewer asks, you answer out loud, Subtext grades it. Three clean passes and the answer is yours." },
  { id: "Map", icon: "bubble_chart", group: "Prepare", sub: "Every answer for this job, grouped by what they're really asking. Click one to read or edit it." },
  { id: "Stories", icon: "auto_stories", group: "Prepare", sub: "The job stories that back your answers up. When they say \"tell me more\", this is what you tell." },
  { id: "Job", icon: "work", group: "Prepare", sub: "The job you're preparing for: the posting, your pay number, and what you'll ask them." }];
const $ = s => document.querySelector(s);
const { esc, mark, anchors, words, NUM, hitAnchor } = Core;
// The anchor strip: *phrases* and numbers from the bit, in order.
const groupOf = b => CL.find(c => c.id === b.cluster);
const badge = g => g ? `<span class="mi badge" style="color:${g.color}">${g.icon}</span>` : "";
const glyph = b => { const g = groupOf(b); return g ? `<span class="mi glyph" style="color:${g.color}">${g.icon}</span> ` : ""; };
const kind = (b, story) => { const g = groupOf(b); return `<div class="kind">${badge(g)}${g ? `<b>${esc(g.name)}</b>` : ""}<span class="muted">${esc(b.title)}${story ? ` <span class="mi" style="font-size:14px;vertical-align:-2px">subdirectory_arrow_right</span> ${esc(story.title)}` : ""}</span></div>`; };
const strip = b => { const a = anchors(b); return a.length ? `<div class="anchors">${a.map(x => `<span class="ds-pill">${mark(x)}</span>`).join("")}</div>` : ""; };
const store = { get: k => { try { return JSON.parse(localStorage.getItem("rh." + k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem("rh." + k, JSON.stringify(v)); } catch (e) {} } };
const POST = DATA.postings.find(p => p.id === store.get("posting")) || DATA.postings[0];
const BITS = POST.bits, CL = DATA.clusters, BANNED = Core.compileBanned(DATA.banned), GRADE = { banned: BANNED, exitKey: DATA.exitKey };
const drillable = BITS.filter(b => b.drill !== false && !b.starter);  // b.starter: still the sample person's words, so it stays out of Drill and Live until it's rewritten
const bitById = Object.fromEntries(BITS.map(b => [b.id, b]));
const STORY = DATA.stories, FOLLOW = DATA.followup;
const storyOf = sid => ({ id: "story:" + sid, sid, title: STORY[sid].title, opener: STORY[sid].say, body: "", exit: DATA.exit, max: S.storyMax, proof: [], asks: ["Tell me more about that."], real: "The story behind it, in a minute." });
const clName = id => CL.find(c => c.id === id).name;
let tab = "Drill";
// Settings, stored in this browser. Defaults are the technique's numbers; change them in the gear dialog.
const DEFAULTS = { voice: "", rate: 1, bitMax: 45, storyMax: 75, strict: false, autoCoach: false, warnAt: 40, overAt: 60 };
const S = Object.assign({}, DEFAULTS, store.get("settings") || {});

// ---------- progress (the only thing stored), keyed by posting ----------
const pk = k => POST.id + "." + k;
const clean = id => store.get(pk("clean." + id)) || 0;
const status = id => clean(id) >= 3 ? 2 : clean(id) > 0 ? 1 : 0;
const readyCount = () => drillable.filter(b => status(b.id) === 2).length;
// After a call: the answers that came up and didn't land, kept per job until each gets a clean pass in Drill.
const todo = () => (store.get(pk("review")) || []).filter(r => drillable.some(b => b.id === r.id));
const todoNote = r => r.none ? "no answer heard" : "missed " + r.miss.join(", ");
const storyClean = sid => store.get(pk("story." + sid)) || 0;
const storyStatus = sid => storyClean(sid) >= 3 ? 2 : storyClean(sid) > 0 ? 1 : 0;
function header() {
  const n = readyCount(), t = drillable.length;
  $("#ready").textContent = `${n} of ${t}`; $("#prog-fill").style.width = (100 * n / t) + "%"; $("#prog").classList.toggle("is-complete", n === t);
  $("#voice").firstElementChild.textContent = store.get("mute") ? "volume_off" : "volume_up";
}
// The interviewer asks aloud (Chrome's own voice, on this machine). Mute with the speaker button.
function say(text, done, onWord) {
  if (store.get("mute") || !window.speechSynthesis) return done();
  const u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; u.rate = S.rate;
  if (onWord) u.onboundary = e => { if (e.name === "word") onWord(text.slice(0, e.charIndex).split(/\s+/).length); };
  const vs = speechSynthesis.getVoices(), v = vs.find(x => x.name === S.voice) || vs.find(x => /en-US/.test(x.lang) && /Natural|Google|Online/.test(x.name)) || vs.find(x => /en-US/.test(x.lang)); if (v) u.voice = v;
  let fired = false; const once = () => { if (!fired) { fired = true; done(); } }; u.onend = once; u.onerror = once;
  speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(once, 12000);
}
// Captions: the question's words appear as the interviewer says them, so the eye reads the question first and the subtext after.
// The voice's word boundaries lead when it sends them; a steady pace covers voices that don't, and a muted interviewer. Returns a cancel.
function sayCaptioned(text, onWord, done) {
  const n = text.split(/\s+/).length, ms = 290 / S.rate; let k = 0, synced = false, t;
  const show = i => { i = Math.min(i, n); if (i > k) { k = i; onWord(k); } };
  if (store.get("mute") || !window.speechSynthesis) { const go = () => { show(k + 1); t = setTimeout(k < n ? go : done, k < n ? ms : 600); }; go(); return () => clearTimeout(t); }
  const pace = () => { if (synced || k >= n) return; show(k + 1); t = setTimeout(pace, ms); };
  t = setTimeout(pace, 450);
  say(text, () => { clearTimeout(t); show(n); done(); }, i => { synced = true; clearTimeout(t); show(i); });
  return () => clearTimeout(t);
}

// ---------- grading (Core.grade; window.grade for the self-check) ----------
const limitOf = bit => bit.max && bit.max !== 45 ? bit.max : S.bitMax;  // bits with their own limit (comp, close, stories) keep it; the rest follow the setting
const grade = (bit, text, seconds) => Core.grade(Object.assign({}, bit, { max: limitOf(bit) }), text, seconds, GRADE);
window.grade = grade;

// ---------- speech ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function listener(onText, onEnd) {
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = "en-US";
  r.onresult = e => { let interim = "", finals = []; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finals.push(t.trim()); else interim += t; } onText(finals, interim.trim()); };
  r.onend = onEnd; r.onerror = e => { if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) micError = e.error; else if (e.error !== "no-speech" && e.error !== "aborted") console.warn("speech", e.error); };
  return r;
}
// Mic state the user can act on. not-allowed: blocked in the address bar. audio-capture: no microphone. unavailable: recognition kept ending at once.
let micError = "";
const MIC_MSG = { "not-allowed": "The microphone is blocked. Click the lock or mic icon in the address bar, allow it, then reload.", "service-not-allowed": "Speech recognition is blocked by the browser's settings.", "audio-capture": "No microphone was found. Plug one in or pick one in the system settings, then reload.", "unavailable": "Speech recognition kept stopping. Check the microphone, then reload." };
const micBanner = () => micError ? `<div class="ds-card banner"><div class="row bad"><span class="mi">mic_off</span><div class="body">${MIC_MSG[micError] || micError}</div></div></div>` : "";
// Hold the mic open for the life of the page. On a file:// page Chrome asks on every recognition start otherwise.
let held = null;
const holdMic = () => { if (!held && navigator.mediaDevices) { held = true; navigator.mediaDevices.getUserMedia({ audio: true }).then(s => { held = s; guessOutput(); }).catch(() => { held = null; }); } };
const banner = text => `<div class="ds-card banner"><div class="row bad"><span class="mi">mic_off</span><div class="body">${text}</div></div></div>`;
const noMic = () => !window.isSecureContext ? banner("The microphone only works over HTTPS or on localhost. Open the app from a secure address.")
  : SR ? "" : banner("This browser has no speech recognition. Subtext listens through Chrome or Edge (desktop or Android). Safari's support is partial, and Firefox has none.");

// ---------- shared pieces ----------
const pageHead = (title, right = "") => { const t = TABS.find(x => x.id === title); return `<header class="ds-page-header"><div><h1 class="ds-page-title">${title}</h1>${t ? `<p class="page-sub">${t.sub}</p>` : ""}</div><div class="ds-page-header-actions">${right}</div></header>`; };
const lbl = (label, html, cls = "") => `<div class="lbl"><span>${label}</span><div class="${cls}">${html}</div></div>`;
const storyBlock = sid => { const s = STORY[sid]; if (!s) return ""; const st = storyStatus(sid); return `<details class="story"><summary><i class="dot s${st}"></i><b>${esc(s.title)}</b><span class="muted">${sid}</span></summary>
  ${strip({ opener: s.say, body: "" })}<div class="script">${mark(s.say)}</div>
  ${record(s)}
  <div class="actions" style="margin-top:8px"><button type="button" class="ds-button is-small" data-story="${sid}"><span class="mi">mic</span> Drill this story</button>${editBtn("story", sid)}</div></details>`; };
function bitBody(b) {
  return `${strip(b)}${lbl("They say", b.asks.map(esc).join("<br>"))}${lbl("They mean", esc(b.real), "big real")}${lbl("Opener", mark(b.opener), "script")}${b.body ? lbl("Then", mark(b.body), "script") : ""}${b.truth ? lbl("True line", esc(b.truth), "script truth") : ""}${b.exit !== "" ? lbl("Exit", esc(DATA.exit), "script") : ""}${b.id === "close" ? lbl("Your questions", POST.questions.map(esc).join("<br>"), "script") : ""}${b.proof.length ? `<p class="cap" style="margin-top:var(--space-4)">Stories behind it</p>${b.proof.map(storyBlock).join("")}` : ""}`;
}
const dlg = $("#bit"); let dlgBit = null;
// One dialog for everything: title, description, body, and a foot built per use (drill button, edit button, or nothing).
let lastFocus = null;
dlg.addEventListener("close", () => { if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); lastFocus = null; });
function openDlg(title, desc, body, drillId, foot = "", sheet = false) {
  if (!dlg.open) lastFocus = document.activeElement;
  $("#bit-title").textContent = title; $("#bit-desc").textContent = desc; $("#bit-body").innerHTML = body;
  dlgBit = drillId ? bitById[drillId] : null;
  dlg.querySelector(".ds-modal-surface").classList.toggle("is-sheet", !!sheet);
  const f = $("#bit-foot"); f.innerHTML = (dlgBit ? `<button type="button" class="ds-button is-small is-primary" id="bit-drill"><span class="mi">mic</span> Drill this one</button>` : "") + foot;
  f.style.display = f.innerHTML ? "" : "none"; if (!dlg.open) dlg.showModal(); $("#bit-body").scrollTop = 0;
}
// Confirm in the app's own dialog: title, consequence, the action's name. Resolves true or false.
function ask(title, body, yes = "OK", danger = false) {
  return new Promise(done => { const d = $("#ask"), y = $("#ask-yes"); $("#ask-title").textContent = title; $("#ask-body").textContent = body;
    y.textContent = yes; y.classList.toggle("is-danger", danger); y.classList.toggle("is-primary", !danger);
    const end = v => { d.onclose = null; if (d.open) d.close(); done(v); };
    y.onclick = () => end(true); $("#ask-no").onclick = () => end(false); d.onclose = () => end(false); d.showModal(); $("#ask-no").focus(); });
}
// Toasts: one line, bottom center, gone in a moment. For saved, copied, reset.
let toastTimer = null;
function toast(msg, tone = "success") {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "ds-toast ds-black-glass"; t.setAttribute("role", "status"); }
  (document.querySelector("dialog[open]") || document.body).appendChild(t);  // inside an open dialog, or the dialog's top layer hides it
  t.innerHTML = `<span class="mi">${tone === "success" ? "check_circle" : tone === "critical" ? "error" : "info"}</span><span>${esc(msg)}</span>`; t.dataset.tone = tone; t.classList.add("is-on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("is-on"), tone === "critical" ? 8000 : 2400);
}
const sec = (title, hint = "") => `<h4 class="sec">${title}${hint ? ` <span class="muted">${hint}</span>` : ""}</h4>`;
const footSave = (id, label = "Save", extra = "") => `<span class="muted" id="ed-msg"></span>${extra}<button type="button" class="ds-button is-small" id="bit-cancel">Cancel</button><button type="button" class="ds-button is-small is-primary" id="${id}"><span class="mi">check</span> ${label}</button>`;
const editBtn = (kind, id) => `<button type="button" class="ds-button is-small" data-edit="${kind}" data-id="${esc(id)}"><span class="mi">edit</span> Edit</button>`;
const showBit = id => { const b = bitById[id]; openDlg(b.title, clName(b.cluster), bitBody(b), b.drill === false ? null : id, b.drill === false ? "" : editBtn("bit", id)); };
const closeBit = () => dlg.close();
$("#bit-close").onclick = closeBit; dlg.onclick = e => { if (e.target === dlg) closeBit(); };
$("#bit-foot").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.id === "bit-drill") { closeBit(); tab = "Drill"; drill.next(dlgBit.id); render(); } else if (b.id === "bit-cancel") closeBit(); else if (b.dataset.edit === "bit") editBit(b.dataset.id); else if (b.dataset.edit === "posting") editPosting(); else if (b.id === "m-new") newInterview(); else if (b.id === "w-go") { store.set("seen", 1); closeBit(); tab = "Drill"; render(); } else if (b.id === "w-how") { store.set("seen", 1); showHow(); } };
$("#bit-body").addEventListener("click", e => {
  const s = e.target.closest("[data-story]"); if (s) { closeBit(); tab = "Drill"; drill.next(dlgBit ? dlgBit.id : drill.bit && drill.bit.id); drill.deeper(s.dataset.story); render(); return; }
  const ed = e.target.closest("[data-edit]"); if (ed) { if (ed.dataset.edit === "story") editStory(ed.dataset.id); else if (ed.dataset.edit === "bit") editBit(ed.dataset.id); else if (ed.dataset.edit === "posting") editPosting(); }
});


// ---------- AI, optional: one connection the user brings, used by four buttons (Coach me, Draft the story, How did that go, Draft the interview).
// Nothing is sent until a button is pressed, the first press of each shows exactly what goes, and AI never runs in Live. ----------
const PROVIDER = { openrouter: "OpenRouter", anthropic: "Anthropic", openai: "OpenAI" };
// OpenRouter's Auto router picked a small model and wrote thin answers, so the default is pinned. Sonnet 5.5 on OpenRouter: $2 per million tokens in, $10 out (December 2026).
const AI_MODEL = { openrouter: "anthropic/claude-sonnet-5.5", anthropic: "claude-sonnet-5-5", openai: "gpt-5" };
(() => { const k = store.get("apikey"); if (k && !store.get("ai")) store.set("ai", { provider: store.get("provider") || "anthropic", key: k }); localStorage.removeItem("rh.apikey"); localStorage.removeItem("rh.provider"); })();
const ai = () => { const a = store.get("ai"); return a && a.key && PROVIDER[a.provider] ? a : null; };
async function aiText(prompt) {
  const a = ai(), model = a.model || AI_MODEL[a.provider];
  const post = (url, headers, body) => fetch(url, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers), body: JSON.stringify(body) });
  let r;
  try {
    r = a.provider === "anthropic"
      ? await post("https://api.anthropic.com/v1/messages", { "x-api-key": a.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, { model, max_tokens: 4000, messages: [{ role: "user", content: prompt }] })
      : await post(a.provider === "openai" ? "https://api.openai.com/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions", { Authorization: "Bearer " + a.key }, { model, messages: [{ role: "user", content: prompt }] });
  } catch (e) { throw new Error(`Couldn't reach ${PROVIDER[a.provider]}. Check the connection and try again.`); }
  const j = await r.json().catch(() => ({})), err = j.error && (j.error.message || (typeof j.error === "string" ? j.error : ""));
  if (!r.ok) throw new Error(`${PROVIDER[a.provider]} refused the request (${r.status}). ${err || ""}`.trim());
  store.set("ailast", j.model || model);
  return a.provider === "anthropic" ? (j.content || []).map(c => c.text || "").join("") : (((j.choices || [])[0] || {}).message || {}).content || "";
}
async function aiJSON(prompt) { const m = (await aiText(prompt)).match(/\{[\s\S]*\}/); try { return Object.assign(JSON.parse(m[0]), { _model: store.get("ailast") }); } catch (e) { throw new Error("The model's answer wasn't usable. Try again."); } }
// The first press of each button shows the exact text that goes out. After that, the line under the button says what's sent.
async function aiOK(feature, prompt) {
  if (store.get("aiok." + feature)) return true;
  const ok = await ask(`Send this to ${PROVIDER[ai().provider]}?`, `It goes from this browser under your account. You'll see this once for this button.\n\n${prompt}`, "Send");
  if (ok) store.set("aiok." + feature, 1); return ok;
}
const aiBtn = (id, label, sends) => ai() ? `<button type="button" class="ds-button" id="${id}" title="Sends ${sends} to ${PROVIDER[ai().provider]}"><span class="mi">auto_awesome</span> ${label}</button>` : "";
const STYLE = "Plain words, contractions, no em dashes, no semicolons.";
const coachPrompt = (q, t, said) => `You are an interview coach. The candidate practiced one spoken answer.
Question asked: ${q}
What the interviewer really wants to know: ${t.real}
${t.opener ? `The answer they prepared: ${Core.plain(t.opener + " " + (t.body || ""))}\n` : ""}What they actually said (speech to text, may have errors): ${said}
Return ONLY JSON: {"note": "two short sentences on the substance: what landed, and the single most important thing to fix. Ignore filler words and transcription errors.", "followup": "the one probing follow-up a sharp interviewer would ask next, based on what they actually said, under 20 words"}
${STYLE}`;
const storyPrompt = notes => `Turn these notes about one work accomplishment into a job story for interview practice. Use only facts and numbers that are in the notes. Never invent any.
Return ONLY JSON: {"title": "a few words", "Situation": "what was going on", "Action": "what the candidate did, first person", "Result": "what changed, with the numbers", "Follow-up": "what got pushed back on or came next, or empty", "Lesson": "one line", "say": "the story as the candidate would say it out loud in under a minute, first person, opening with the result and its number, with two or three key phrases wrapped in *asterisks*"}
Every number in "say" must also appear in Situation, Action or Result. ${STYLE}
NOTES:
${notes.slice(0, 6000)}`;
const mockPrompt = results => `You are an interview coach reviewing a five-question practice run (speech to text, may have errors).
${results.map((x, i) => `${i + 1}. Question: ${x.ask}\nWhat they mean: ${x.bit.real}\nSaid: ${x.text || "(nothing heard)"}\nChecks missed: ${x.r.empty ? "nothing heard" : x.r.checks.filter(c => !c.ok).map(c => c.label).join(", ") || "none"}`).join("\n\n")}
Return ONLY JSON: {"read": "two or three sentences on the pattern across the answers: where an interview that went like this would be headed", "weakest": "which answer was weakest and why, one sentence", "next": "the one thing to drill next, one sentence"}
${STYLE}`;
// Ugh, the character: the mark's lines rearranged into a face. It reacts, it never explains.
// Loading, empty states and the moment a question gets decoded. Never next to the logo.
const UGH_FACE = { meh: [[12, 16], [36, 16], [12, 40]], unimpressed: [[8, 20], [36, 20], [24, 16]], what: [[12, 24], [44, 12], [24, 16]], hmm: [[12, 24], [44, 12], [32, 24]] };
const UGH_LOOP = { idle: `<rect x="12" y="20" width="16" height="8" rx="4" style="fill:var(--ink)"><animate attributeName="x" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="12;12;8;8;16;16;12;12;8;8;12;12;12;12;12"/><animate attributeName="width" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="16;16;16;16;16;16;16;16;20;20;24;24;24;24;16"/><animate attributeName="height" dur="10.26s" repeatCount="indefinite" keyTimes="0.0000;0.0780;0.0848;0.0916;0.5068;0.5234;0.5400;0.6345;0.6404;0.6462;0.6589;0.6647;0.6706;0.8928;0.8996;0.9064;1.0000" values="8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8"/><animate attributeName="y" dur="10.26s" repeatCount="indefinite" keyTimes="0.0000;0.0780;0.0848;0.0916;0.5068;0.5234;0.5400;0.6345;0.6404;0.6462;0.6589;0.6647;0.6706;0.8928;0.8996;0.9064;1.0000" values="20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0"/></rect><rect x="36" y="20" width="16" height="8" rx="4" style="fill:var(--ink)"><animate attributeName="x" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="36;36;32;32;40;40;36;36;36;36;44;44;44;44;36"/><animate attributeName="width" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="16;16;16;16;16;16;16;16;20;20;12;12;12;12;16"/><animate attributeName="height" dur="10.26s" repeatCount="indefinite" keyTimes="0.0000;0.0780;0.0848;0.0916;0.5068;0.5234;0.5400;0.6345;0.6404;0.6462;0.6589;0.6647;0.6706;0.8928;0.8996;0.9064;1.0000" values="8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8"/><animate attributeName="y" dur="10.26s" repeatCount="indefinite" keyTimes="0.0000;0.0780;0.0848;0.0916;0.5068;0.5234;0.5400;0.6345;0.6404;0.6462;0.6589;0.6647;0.6706;0.8928;0.8996;0.9064;1.0000" values="20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0"/></rect><rect x="12" y="36" width="40" height="8" rx="4" style="fill:var(--sig)"><animate attributeName="x" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="12;12;12;12;12;12;12;12;24;24;24;24;32;32;12"/><animate attributeName="width" dur="10.26s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.1365;0.1754;0.2339;0.2583;0.3168;0.3460;0.3947;0.4386;0.5945;0.6101;0.7368;0.7758;0.9513;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="40;40;40;40;40;40;40;40;16;16;16;16;24;24;40"/></rect>`, live: `<rect x="12" y="20" width="16" height="8" rx="4" style="fill:var(--ink)"><animate attributeName="x" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="12;12;12;12;12;12;12;12;12"/><animate attributeName="width" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="16;16;24;24;24;24;16;16;16"/><animate attributeName="height" dur="7.00s" repeatCount="indefinite" keyTimes="0.0000;0.1714;0.1814;0.1914;0.3929;0.4014;0.4100;0.4286;0.4371;0.4457;0.7929;0.8029;0.8129;1.0000" values="8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8"/><animate attributeName="y" dur="7.00s" repeatCount="indefinite" keyTimes="0.0000;0.1714;0.1814;0.1914;0.3929;0.4014;0.4100;0.4286;0.4371;0.4457;0.7929;0.8029;0.8129;1.0000" values="20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0"/></rect><rect x="36" y="20" width="16" height="8" rx="4" style="fill:var(--ink)"><animate attributeName="x" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="36;36;44;44;44;44;36;36;36"/><animate attributeName="width" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="16;16;12;12;12;12;16;16;16"/><animate attributeName="height" dur="7.00s" repeatCount="indefinite" keyTimes="0.0000;0.1714;0.1814;0.1914;0.3929;0.4014;0.4100;0.4286;0.4371;0.4457;0.7929;0.8029;0.8129;1.0000" values="8;8;1.5;8;8;1.5;8;8;1.5;8;8;1.5;8;8"/><animate attributeName="y" dur="7.00s" repeatCount="indefinite" keyTimes="0.0000;0.1714;0.1814;0.1914;0.3929;0.4014;0.4100;0.4286;0.4371;0.4457;0.7929;0.8029;0.8129;1.0000" values="20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0;23.25;20.0;20.0"/></rect><rect x="12" y="36" width="40" height="8" rx="4" style="fill:var(--sig)"><animate attributeName="x" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="12;12;24;24;32;32;12;12;12"/><animate attributeName="width" dur="7.00s" repeatCount="indefinite" calcMode="spline" keyTimes="0.0000;0.3357;0.3571;0.6286;0.6929;0.8643;0.9286;1.0000;1.0000" keySplines="0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1;0.45 0 0.2 1" values="40;40;16;16;24;24;40;40;40"/></rect>` };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function ugh(kind) {
  const inner = UGH_LOOP[kind] && !calm() ? UGH_LOOP[kind] : (UGH_FACE[kind] || UGH_FACE.meh).map(([x, w], i) => `<rect x="${x}" y="${i < 2 ? 20 : 36}" width="${w}" height="8" rx="4" style="fill:var(${i < 2 ? "--ink" : "--sig"})"/>`).join("");
  return `<svg class="ugh" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
}
// The decode: what they meant, swept with the Signal highlight. held skips the sweep on a repaint of the same question.
const decode = (real, face, held) => `<div class="decode"><div class="body"><p class="cap">They mean</p><p class="meant"><mark class="grab${held ? " held" : ""}">${esc(real)}</mark></p></div>${ugh(face)}</div>`;
const aiBlock = (o, render) => !o ? "" : o === "loading" ? `<div class="coach"><div class="thinking">${ugh("idle")}<p class="muted" role="status">Thinking</p></div></div>` : o.error ? `<div class="coach"><div class="row bad"><span class="mi">error</span><div class="body">${esc(o.error)}</div></div></div>` : `<div class="coach">${render(o)}${o._model ? `<p class="muted small" style="margin:var(--space-3) 0 0">From ${esc(o._model)}</p>` : ""}</div>`;

// Sign in with OpenRouter (PKCE): it sends the user back here with a code, which this page swaps for a key. No server involved.
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function openRouterSignIn() {
  const v = b64url(crypto.getRandomValues(new Uint8Array(32))); sessionStorage.setItem("rh.or", v);
  const ch = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  location.href = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(location.origin + location.pathname)}&code_challenge=${ch}&code_challenge_method=S256&key_label=Subtext`;
}
async function openRouterReturn() {
  const code = new URLSearchParams(location.search).get("code"), v = sessionStorage.getItem("rh.or"); if (!code || !v) return;
  history.replaceState(null, "", location.pathname); sessionStorage.removeItem("rh.or");
  try { const r = await fetch("https://openrouter.ai/api/v1/auth/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, code_verifier: v, code_challenge_method: "S256" }) });
    const j = await r.json(); if (!r.ok || !j.key) throw 0; store.set("ai", { provider: "openrouter", key: j.key }); toast("Connected to OpenRouter"); }
  catch (e) { toast("OpenRouter sign-in didn't finish. Try again from Settings.", "critical"); }
}

// ---------- Editor: bits, stories, interviews. Each save changes a copy of the pack, checks it against the content rules (Core.merge), keeps it in this browser, and reloads. ----------
const field = (id, label, value, kind = "input", hint = "") => `<div class="ds-field"><label class="ds-field-label" for="${id}">${label}${hint ? ` <span class="muted" style="font-weight:400">${hint}</span>` : ""}</label>${kind === "textarea" ? `<textarea class="ds-input" id="${id}" rows="3">${esc(value)}</textarea>` : `<input class="ds-input" id="${id}" value="${esc(value).replace(/"/g, "&quot;")}">`}</div>`;
const lines = v => v.split("\n").map(x => x.trim()).filter(Boolean), commas = v => v.split(",").map(x => x.trim()).filter(Boolean);
const ERR_FIELD = [[/opener of/, "e-opener", "e-why1"], [/isn't in its record/, "e-say"], [/three questions/, "e-qs"], [/names story/, "e-proof"], [/true line/, "e-truth"], [/rapport/, "e-rap"],
  [/needs a title/, "e-title"], [/needs a question/, "e-asks"], [/link needs/, "r-url"], [/20 MB|store the file/, "r-file"], [/Company name|already in your jobs/, "m-company"], [/needs an id|already exists/, "e-id"], [/the Result, or/, "e-Result"],
  [/job description text/, "r-text"], [/notes to draft/, "e-notes"]];
// The footer says it; the field it concerns is marked and focused, so the fix is where the eye lands.
function edMsg(text, cls = "bad") {
  const m = $("#ed-msg"); if (m) { m.textContent = text; m.className = cls; }
  for (const x of document.querySelectorAll("#bit .field-err")) x.remove(); for (const x of document.querySelectorAll('#bit [aria-invalid="true"]')) x.removeAttribute("aria-invalid");
  if (cls !== "bad") return;
  const hit = ERR_FIELD.find(([re]) => re.test(text)), el = hit && hit.slice(1).map(id => document.getElementById(id)).find(Boolean); if (!el) return;
  (el.closest(".ds-field") || el.parentElement).insertAdjacentHTML("beforeend", `<div class="field-err">${esc(text.replace(/^Not saved\. /, ""))}</div>`);
  el.setAttribute("aria-invalid", "true"); el.focus();
}
// change(pack) edits the copy in place and returns nothing, or a sentence saying why it can't.
function commit(change, btn, msg = "Saved") {
  const p = JSON.parse(JSON.stringify(PACK));
  let err; try { err = change(p); } catch (e) { err = e.message; }
  if (!err) err = Core.merge(p).error;
  if (err) { edMsg("Not saved. " + err); return false; }
  try { localStorage.setItem("rh.pack", JSON.stringify(p)); } catch (e) { edMsg("Not saved. This browser's storage is full."); return false; }
  const src = store.get("source"); if (src && !src.edited) store.set("source", Object.assign(src, { edited: true }));
  if (btn) btn.disabled = true; toast(msg); setTimeout(() => location.reload(), 600); return true;
}
const rawPosting = p => p.postings[POST.id];
function editBit(id, fresh) {
  const b = fresh ? { id: "", cluster: "craft", title: "", asks: [], real: "", opener: "", body: "", truth: "", keys: [], proof: [], max: 45 } : bitById[id];
  const base = PACK.content.bits.find(x => x.id === id), templated = base && /\{\w+\}/.test(base.opener + (base.body || ""));
  const clusters = CL.filter(c => !["lines", "rapport", "ask", "comp"].includes(c.id));
  openDlg(fresh ? "New answer" : b.title, fresh ? "An answer this job needs that the base set lacks." : base ? "Changes apply to this job only, unless you tick the box." : "An answer for this job only.",
    `<div class="form">${fresh ? `${sec("Where it lives")}<div class="two">${field("e-id", "Id", "", "input", "lowercase, no spaces")}<div class="ds-field"><label class="ds-field-label" for="e-cluster">Cluster</label><select class="ds-select" id="e-cluster">${clusters.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div></div>` : ""}
    ${sec("The question")}${field("e-title", "Title", b.title)}${field("e-asks", "They say", b.asks.join("\n"), "textarea", "one question per line")}${field("e-real", "They mean", b.real, "input", "the real question under it")}
    ${sec("The answer", "*asterisks* mark key phrases")}${field("e-opener", "Opener", b.opener, "textarea", "one sentence with a number, about 15 words")}${field("e-body", "Then", b.body, "textarea", "two or three sentences")}${field("e-truth", "True line", b.truth || "", "input", "optional, for a soft spot")}
    ${sec("Routing and proof")}<div class="two">${field("e-keys", "Routing words", b.keys.join(", "), "input", "comma separated")}${field("e-proof", "Story IDs", b.proof.join(", "), "input", "comma separated, from Stories")}</div>
    ${field("e-max", "Limit", String(b.max || 45), "input", "seconds")}
    ${base && !templated ? `<label class="ds-check"><input type="checkbox" id="e-all"> Change it for every job</label>` : ""}</div>`, null, footSave("e-save"), true);
  $("#e-save").onclick = e => {
    const bid = fresh ? $("#e-id").value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "") : id, all = $("#e-all") && $("#e-all").checked;
    const f = { title: $("#e-title").value.trim(), asks: lines($("#e-asks").value), real: $("#e-real").value.trim(), opener: $("#e-opener").value.trim(), body: $("#e-body").value.trim(), truth: $("#e-truth").value.trim(),
      keys: commas($("#e-keys").value), proof: commas($("#e-proof").value).map(x => x.toUpperCase()), max: +$("#e-max").value || 45 };
    commit(p => {
      if (!bid) return "The answer needs an id.";
      const P = rawPosting(p), base = p.content.bits.find(x => x.id === bid), extra = (P.extra = P.extra || []).find(x => x.id === bid);
      if (base && f.opener !== base.opener) delete base.starter;
      if (fresh) { if (base || extra) return `An answer called ${bid} already exists.`; P.extra.push(Object.assign({ id: bid, cluster: $("#e-cluster").value }, f)); return; }
      if (extra) { Object.assign(extra, f); return; }
      P.overrides = P.overrides || {};
      if (all) { Object.assign(base, f); delete P.overrides[bid]; return; }
      const def = { body: "", truth: "", max: 45, keys: [], proof: [] };  // base bit: keep only what differs, as this interview's override
      const diff = Object.fromEntries(Object.entries(f).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(base[k] !== undefined ? base[k] : def[k])));
      if (Object.keys(diff).length) P.overrides[bid] = diff; else delete P.overrides[bid];
    }, e.currentTarget);
  };
}

// Stories: one record per job story (what happened, what you did, what changed), plus the minute you say out loud.
const REC_FIELDS = [["Situation", "What was going on"], ["Action", "What you did"], ["Result", "What changed, with the number"], ["Follow-up", "What got pushed back on, or what came next"], ["Lesson", "What you'd tell someone else"]];
const record = s => Object.keys(s.db).length ? `<div class="dbrec">${Object.entries(s.db).map(([k, v]) => `<div class="lbl"><span>${k}</span><div>${esc(v)}</div></div>`).join("")}</div>` : "";
const allBits = p => [...p.content.bits, ...Object.values(p.postings).flatMap(P => [...(P.extra || []), ...Object.values(P.overrides || {})])];
function linkStory(p, bid, sid) {  // add the story to a bit's proof: the base bit (every interview), or this interview's own bit; an override's proof list too, since it wins
  const P = rawPosting(p), add = t => { t.proof = [...new Set([...(t.proof || []), sid])]; };
  const own = (P.extra || []).find(x => x.id === bid); add(own || p.content.bits.find(x => x.id === bid));
  const o = (P.overrides || {})[bid]; if (!own && o && o.proof) add(o);
}
function editStory(sid) {
  const s = sid ? PACK.stories[sid] : { title: "", say: "" };
  const links = drillable.filter(b => !sid || !b.proof.includes(sid));
  openDlg(sid ? s.title : "New story", "A job story: what was going on, what you did, what changed. Every number you say out loud has to be in the record.",
    `<div class="form">${ai() ? `${sec("Draft from notes", "optional")}${field("e-notes", "Notes", "", "textarea", "a resume bullet, or what happened, with the numbers")}<div class="actions">${aiBtn("e-draft", "Draft the story", "your notes")}</div>${sec("The story")}` : ""}${field("e-title", "Title", s.title, "input", "a few words you'll recognize")}
    ${sec("The record")}${REC_FIELDS.map(([k, hint]) => field("e-" + k, k, s[k] || "", "textarea", hint)).join("")}
    ${sec("Say it in a minute", "*asterisks* mark key phrases; blank uses the Result")}${field("e-say", "", s.say || "", "textarea")}
    ${links.length ? `<div class="ds-field"><label class="ds-field-label" for="e-link">Proof for <span class="muted" style="font-weight:400">the answer this story backs up; Go deeper drills it</span></label><select class="ds-select" id="e-link"><option value="">not yet</option>${links.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join("")}</select></div>` : ""}</div>`,
    null, footSave("e-save", "Save", sid ? `<button type="button" class="ds-button is-small is-minimal" id="e-del" style="color:var(--status-critical-text)">Delete</button>` : ""), true);
  $("#e-say").rows = 6;
  $("#e-save").onclick = e => commit(p => {
    const id = sid || (() => { let n = 1; while (p.stories["S" + String(n).padStart(2, "0")]) n++; return "S" + String(n).padStart(2, "0"); })();
    const rec = { title: $("#e-title").value.trim(), say: $("#e-say").value.trim() };
    for (const [k] of REC_FIELDS) { const v = $("#e-" + k).value.trim(); if (v) rec[k] = v; }
    if (!rec.title) return "The story needs a title.";
    if (!rec.say && !rec.Result) return "Fill in the Result, or what you'd say.";
    (p.stories = p.stories || {})[id] = rec;
    const l = $("#e-link") && $("#e-link").value; if (l) linkStory(p, l, id);
  }, e.currentTarget);
  if ($("#e-draft")) $("#e-draft").onclick = async e => {
    const btn = e.currentTarget, notes = $("#e-notes").value.trim(); if (!notes) return edMsg("Write a few notes to draft from.");
    const prompt = storyPrompt(notes); if (!await aiOK("story", prompt)) return;
    btn.disabled = true; edMsg("Drafting", "muted");
    try { const d = await aiJSON(prompt); for (const k of ["title", ...REC_FIELDS.map(x => x[0]), "say"]) if (typeof d[k] === "string" && document.getElementById("e-" + k)) document.getElementById("e-" + k).value = d[k];
      edMsg("Drafted. Read it, fix anything that isn't true, then save.", "muted"); } catch (x) { edMsg(x.message); }
    btn.disabled = false;
  };
  if (sid) $("#e-del").onclick = async e => { const btn = e.currentTarget; if (!await ask(`Delete "${s.title}"?`, "It comes off every answer it backs up. This can't be undone.", "Delete", true)) return;
    commit(p => { delete p.stories[sid]; for (const b of allBits(p)) if (b.proof) b.proof = b.proof.filter(x => x !== sid); }, btn, "Deleted"); };
}
function storiesView() {
  const used = sid => drillable.filter(b => b.proof.includes(sid));
  const cards = Object.entries(STORY).map(([sid, s]) => { const u = used(sid);
    const res = s.db.Result;
    return `<section class="ds-card storycard"><header><i class="dot s${storyStatus(sid)}"></i><h3>${esc(s.title)}</h3><span class="muted">${sid}</span></header>
      ${res ? `<p class="result">${esc(res)}</p><details class="say"><summary>Say it in a minute</summary>${strip({ opener: s.say, body: "" })}<div class="script">${mark(s.say)}</div></details>` : `<div class="script">${mark(s.say)}</div>`}<p class="muted small">${u.length ? "Proof for: " + u.map(b => esc(b.title)).join(", ") : "Not behind any answer yet. Pick one in Edit to drill it."}</p>
      <div class="actions">${u.length ? `<button type="button" class="ds-button is-small" data-sdrill="${sid}"><span class="mi">mic</span> Drill</button>` : ""}${editBtn("story", sid)}</div></section>`; });
  return `<div class="page">${pageHead("Stories", `<button type="button" class="ds-button is-small is-primary" id="st-new"><span class="mi">add</span> New story</button>`)}
    <div class="stack">${cards.join("") || `<div class="ds-empty-state">${ugh("meh")}No stories yet. Add the first one.</div>`}</div></div>`;
}

// The job requisition: a link, a file, or the pasted text. The file itself stays in this browser (IndexedDB), the rest in the pack.
const idb = (mode, fn) => new Promise((ok, no) => { const o = indexedDB.open("subtext", 1); o.onupgradeneeded = () => o.result.createObjectStore("files"); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction("files", mode), r = fn(t.objectStore("files")); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); }; });
const fileGet = k => idb("readonly", s => s.get(k)), filePut = (k, v) => idb("readwrite", s => s.put(v, k)), fileDel = k => idb("readwrite", s => s.delete(k));
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";
const reqFields = (r = {}) => `${sec("The job posting", "link it, upload it, or paste it")}${field("r-url", "Link", r.url || "", "input", "https://")}
  <div class="ds-field"><span class="ds-field-label">File</span><label class="drop" id="r-drop"><span class="mi">upload_file</span><span><b>Drop the job description here</b> or choose a file. PDF, Word or text.</span><input type="file" class="ds-sr-only" id="r-file" accept=".pdf,.doc,.docx,.txt,.md,.rtf,.htm,.html"></label>
  <div class="drop-status" id="r-status" role="status">${r.file ? `${esc(r.file.name)}, ${kb(r.file.size)}, stored in this browser` : "No file yet"}</div></div>
  ${field("r-text", "Text", r.text || "", "textarea", "paste the job description, or a file above fills this in")}`;
const kb = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + " KB" : (n / 1e6).toFixed(1) + " MB";
function wireReq() {  // a text file fills the text box; other files are kept as they are
  const drop = $("#r-drop");
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("is-over"); }; drop.ondragleave = () => drop.classList.remove("is-over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("is-over"); if (!e.dataTransfer.files.length) return; $("#r-file").files = e.dataTransfer.files; $("#r-file").dispatchEvent(new Event("change")); };
  $("#r-file").onchange = async e => { const f = e.target.files[0]; if (f) $("#r-status").textContent = `${f.name}, ${kb(f.size)}, saved when you save`; if (!f || $("#r-text").value.trim()) return;
    try { $("#r-text").value = await fileText(f); $("#r-status").textContent = `${f.name}, text read, saved when you save`; } catch (x) { $("#r-status").textContent = `${f.name} saved. ${x.message}`; } };
}
// The text of a file, read in this browser. A Word file is a zip, opened with the browser's own unzip. A PDF needs a reader (pdf.js),
// fetched from jsDelivr the first time one is opened. The file itself goes nowhere.
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
async function fileText(f, meta) {
  const n = f.name.toLowerCase();
  if (/\.pdf$/.test(n)) {
    let lib; try { lib = await import(PDFJS + "pdf.min.mjs"); } catch (e) { throw new Error("Couldn't fetch the PDF reader. Check the connection, or paste the text."); }
    lib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
    const doc = await lib.getDocument({ data: await f.arrayBuffer() }).promise, out = [];
    for (let i = 1; i <= doc.numPages; i++) { const items = (await (await doc.getPage(i)).getTextContent()).items; out.push(items.map(x => x.str + (x.hasEOL ? "\n" : "")).join(""));
      if (i === 1 && meta) { const h = Math.max(...items.map(x => x.str.trim() ? x.height : 0)); meta.big = items.filter(x => x.height === h).map(x => x.str).join(" ").replace(/\s+/g, " ").trim(); } }  // the biggest type on page 1: on a LinkedIn profile, the name
    const text = out.join("\n\n").trim(); if (!text) throw new Error("That PDF has no text in it, only pictures. Paste the text."); return text;
  }
  if (/\.docx$/.test(n)) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer), dec = new TextDecoder();
    let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("That Word file couldn't be read. Paste the text.");
    for (let p = v.getUint32(e + 16, true), i = v.getUint16(e + 10, true); i > 0; i--) {
      const nl = v.getUint16(p + 28, true), name = dec.decode(b.subarray(p + 46, p + 46 + nl));
      if (name === "word/document.xml") { const h = v.getUint32(p + 42, true), at = h + 30 + v.getUint16(h + 26, true) + v.getUint16(h + 28, true), raw = b.subarray(at, at + v.getUint32(p + 20, true));
        const xml = v.getUint16(p + 10, true) === 8 ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : dec.decode(raw);
        return [...new DOMParser().parseFromString(xml, "application/xml").getElementsByTagName("w:p")].map(x => [...x.getElementsByTagName("w:t")].map(t => t.textContent).join("")).join("\n").replace(/\n{3,}/g, "\n\n").trim(); }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    throw new Error("That Word file couldn't be read. Paste the text.");
  }
  if (/\.html?$/.test(n)) return new DOMParser().parseFromString(await f.text(), "text/html").body.textContent.replace(/\n\s*\n+/g, "\n\n").trim();
  if (/\.(txt|md)$/.test(n) || /^text\//.test(f.type)) return f.text();
  throw new Error("That kind of file can't be read here. Paste the text.");
}
// Read the form; store a new file under the interview's id. Returns the req for the pack, or a string saying why not.
async function readReq(pid, prev) {
  const url = $("#r-url").value.trim(), text = $("#r-text").value.trim(), f = $("#r-file").files[0];
  if (url && !safeUrl(url)) return "The link needs to start with https:// or http://.";
  let file = prev && prev.file || null;
  if (f) { if (f.size > 20e6) return "That file is over 20 MB."; try { await filePut("req." + pid, f); } catch (e) { return "This browser wouldn't store the file."; } file = { name: f.name, type: f.type, size: f.size }; }
  return url || text || file ? { url, text, file } : null;
}
function editPosting() {
  const p = PACK.postings[POST.id], kills = drillable.map(b => `<option value="${b.id}" ${p.kill === b.id ? "selected" : ""}>${esc(b.title)}</option>`).join("");
  const why = p.why_us || { opener: "", body: "" };
  openDlg(p.name, "The job you're preparing for. Answers are edited from their cards on the Map.",
    `<div class="form">${sec("The job")}<div class="two">${field("e-name", "Name", p.name)}${field("e-role", "Role", p.role)}</div>
    ${reqFields(p.req)}
    ${sec("Comp", "one number, then silence")}<div class="two">${field("e-target", "Target", p.target || "")}${field("e-fallback", "If they push", p.fallback || "")}</div>
    ${sec("Why us")}${field("e-why1", "Opener", why.opener, "textarea", "one concrete reason with a number")}${field("e-why2", "Then", why.body, "textarea")}
    ${sec("On the call")}<div class="ds-field"><label class="ds-field-label" for="e-kill">The kill question <span class="muted" style="font-weight:400">the question they'll press hardest on</span></label><select class="ds-select" id="e-kill"><option value="">none</option>${kills}</select></div>
    ${field("e-qs", "Your three questions", (p.questions || []).join("\n"), "textarea", "one per line")}
    ${field("e-rap", "Rapport", (p.rapport || []).map(r => [r.who, r.fact, r.use, r.src, r.round].filter((x, i) => i < 4 || x).join(" | ")).join("\n"), "textarea", "one per line: who | fact | how to use it | source")}</div>`, null, footSave("e-save"), true);
  wireReq();
  $("#e-save").onclick = async e => {
    const btn = e.currentTarget; btn.disabled = true; const req = await readReq(p.id, p.req); btn.disabled = false;
    if (typeof req === "string") return edMsg(req);
    commit(q => { Object.assign(rawPosting(q), { name: $("#e-name").value.trim(), role: $("#e-role").value.trim(), req, target: $("#e-target").value.trim(), fallback: $("#e-fallback").value.trim(),
      why_us: { opener: $("#e-why1").value.trim(), body: $("#e-why2").value.trim() }, kill: $("#e-kill").value, questions: lines($("#e-qs").value),
      rapport: lines($("#e-rap").value).map(l => { const [who = "", fact = "", use = "", src = "", round = ""] = l.split("|").map(x => x.trim()); return Object.assign({ who, fact, use, src }, ROUNDS[round] ? { round } : {}); }) }); }, btn);
  };
}
const dots = cur => {
  const groups = CL.map(c => ({ c, bits: drillable.filter(b => b.cluster === c.id) })).filter(g => g.bits.length);
  return `<div class="bits" role="group" aria-label="Pick an answer">${groups.map(g => `<div class="grp"><span>${esc(g.c.name)}</span><div>${g.bits.map(b => `<button type="button" class="dot s${status(b.id)}${b.id === cur ? " cur" : ""}" data-pick="${b.id}" title="${esc(b.title)}" aria-label="${esc(b.title)}${b.id === cur ? ", current" : ""}" aria-current="${b.id === cur}"></button>`).join("")}</div></div>`).join("")}</div>`;
};

// ---------- Drill: one bit at a time, spoken, graded. Misses come back sooner. ----------
const drill = {
  bit: null, ask: "", rec: null, phase: "ask", t0: 0, finals: [], interim: "", timer: null, last: null, result: null, mock: null, wait: null, story: null, coach: null,
  // Go deeper: the story behind the current bit, as its own pass. Cycles through the bit's proof IDs.
  deeper(sid) { this.stop(); clearTimeout(this.wait); const b = this.bit; const ids = b.proof.filter(x => STORY[x]); if (!ids.length) return; const i = sid ? ids.indexOf(sid) : (this.story ? (ids.indexOf(this.story.sid) + 1) % ids.length : 0); this.story = storyOf(ids[Math.max(i, 0)]); this.ask = this.story.asks[0]; this.coach = null; this.phase = "ask"; this.finals = []; this.interim = ""; this.result = null; this.t0 = 0; },
  target() { return this.story || this.bit; },
  pick(id) {
    if (id) return bitById[id];
    const due = todo().find(r => r.id !== (this.last && this.last.id)); if (due) return bitById[due.id];  // the last call's misses come first
    const pool = drillable.filter(b => b.id !== (this.last && this.last.id));
    const w = pool.map(b => 1 + 3 * (3 - Math.min(clean(b.id), 3))), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot; for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; } return pool[pool.length - 1];
  },
  next(id) { this.asked = (this.asked || 0) + 1; this.stop(); clearTimeout(this.wait); this.story = null; this.coach = null; this.last = this.bit; this.bit = this.pick(id); this.ask = this.bit.asks[Math.floor(Math.random() * this.bit.asks.length)]; this.phase = "ask"; this.finals = []; this.interim = ""; this.result = null; this.t0 = 0; },
  start() {
    if (!SR || this.phase === "listening" || this.phase === "asking") return;
    this.phase = "asking"; this.shown = 0; this.paint();
    this.uncap = sayCaptioned(this.ask, k => this.caption(k), () => { if (this.phase === "asking") { this.revealed = this.ask; this.listen(); } });
  },
  caption(k) { this.shown = k; document.querySelectorAll("#drill-q .w").forEach((w, i) => w.classList.toggle("on", i < k)); },
  // Cut the question short and answer now (the button while it's asking, or Space).
  skipAsk() { if (this.uncap) this.uncap(); speechSynthesis.cancel(); this.revealed = this.ask; this.listen(); },
  listen() {
    holdMic(); this.finals = []; this.interim = ""; this.t0 = 0; this.phase = "listening"; let lastHeard = Date.now();
    this.rec = listener((f, i) => { if (!this.t0 && (f.length || i)) this.t0 = Date.now(); if (f.length || i) lastHeard = Date.now(); this.finals.push(...f); this.interim = i; },
                        () => { if (this.phase === "listening") this.finish(); });
    this.rec.start();
    this.timer = setInterval(() => { if (this.t0 && Date.now() - lastHeard > 2200) this.stop(); this.paint(true); }, 200);
    this.paint();
  },
  stop() { clearInterval(this.timer); this.timer = null; if (this.phase === "asking") { if (this.uncap) this.uncap(); speechSynthesis.cancel(); this.phase = "ask"; } if (this.rec) { const r = this.rec; this.rec = null; try { r.stop(); } catch (e) {} if (this.phase === "listening") this.finish(); } },
  seconds() { return this.t0 ? (Date.now() - this.t0) / 1000 : 0; },
  text() { return (this.finals.join(" ") + " " + this.interim).trim(); },
  finish() {
    this.phase = "graded"; clearInterval(this.timer); this.timer = null;
    const text = this.text(), secs = this.seconds(), t = this.target();
    this.result = text ? grade(t, text, secs) : { checks: [], pass: false, hits: [], empty: true };
    this.coach = null;
    if (!this.result.empty) { if (this.story && !this.story.sid) {} else if (this.story) store.set(pk("story." + this.story.sid), this.result.pass ? storyClean(this.story.sid) + 1 : 0); else { store.set(pk("clean." + this.bit.id), this.result.pass ? clean(this.bit.id) + 1 : 0); if (this.result.pass) store.set(pk("review"), todo().filter(r => r.id !== this.bit.id)); } }
    header(); this.paint();
    if (S.autoCoach && ai() && !this.mock && !this.result.empty) this.coachMe();
    if (this.mock) {  // Mock: five in a row, no Peek, the next one asks itself after a short look at the verdict.
      this.mock.results.push({ bit: this.bit, ask: this.ask, r: this.result, text });
      this.wait = setTimeout(() => { if (this.mock.results.length >= this.mock.n) { this.phase = "mocksum"; this.paint(); } else { this.next(); this.start(); } }, this.result.pass ? 2500 : 4500);
    }
  },
  async coachMe() {
    const prompt = coachPrompt(this.ask, this.target(), this.text()); if (!await aiOK("coach", prompt)) return;
    this.coach = "loading"; this.paint();
    try { this.coach = await aiJSON(prompt); } catch (e) { this.coach = { error: e.message }; } this.paint();
  },
  // The follow-up is answered like a story: same checks, no pass count of its own.
  followUp() { const q = this.coach.followup; this.stop(); this.story = { id: "followup", sid: "", title: "Follow-up", opener: "", body: "", exit: "", num: false, max: S.storyMax, proof: [], asks: [q], real: "What a sharp interviewer asks next" };
    this.ask = q; this.coach = null; this.phase = "ask"; this.finals = []; this.interim = ""; this.result = null; this.t0 = 0; this.start(); },
  async mockRead() {
    const m = this.mock, prompt = mockPrompt(m.results); if (!await aiOK("mock", prompt)) return;
    m.read = "loading"; this.paint();
    try { m.read = await aiJSON(prompt); } catch (e) { m.read = { error: e.message }; } this.paint();
  },
  startMock(n) { this.mock = { n, results: [] }; this.next(); this.start(); },
  endMock() { clearTimeout(this.wait); this.stop(); this.mock = null; this.phase = "ask"; this.result = null; this.paint(); },
  paint(tick) {
    const b = this.bit; if (!b) return;
    if (tick) {  // every 200ms while listening: touch the timer only when the second changed, the transcript only when the text changed
      const t = $("#drill-timer"); if (t) { const s = this.seconds(), max = limitOf(this.target()), shown = s.toFixed(0), cls = "timer" + (s > max ? " over" : s > max - 10 ? " warn" : ""); if (t.textContent !== shown) t.textContent = shown; if (t.className !== cls) t.className = cls; announce(s > max ? "Over time." : s > max - 10 ? "Ten seconds left." : ""); }
      const tr = $("#drill-live"), txt = this.text() || "Listening"; if (tr && tr.textContent !== txt) tr.textContent = txt; return; }
    const el = $("#drill"); if (el) el.innerHTML = this.html();
  },
  html() {
    const b = this.bit, r = this.result, m = this.mock, s = this.story, t = this.target();
    const nClean = s ? storyClean(s.sid) : clean(b.id), hasStories = b.proof.some(x => STORY[x]);
    // The question shows once it's been asked. Before that, a prompt; while it's asked, captions; the decode only after the last word.
    const revealed = this.revealed === this.ask || !SR, asking = this.phase === "asking", graded = this.phase === "graded", lv = level();
    const q = revealed ? `<div class="display">${esc(this.ask)}</div>`
      : asking ? `<div class="display" id="drill-q" aria-label="${esc(this.ask)}">${this.ask.split(/\s+/).map((w, i) => `<span class="w${i < this.shown ? " on" : ""}" aria-hidden="true">${esc(w)} </span>`).join("")}</div>`
      : `<div class="display waiting">Press the mic to hear the question.</div>`;
    const held = revealed && this.swept === this.ask; if (revealed) this.swept = this.ask;
    let stage;
    if (this.phase === "mocksum") {
      const ok = m.results.filter(x => x.r.pass).length;
      return `<div class="ds-card"><div class="verdict"><div class="display">Mock: ${ok} of ${m.n} clean.</div>${ugh(ok === m.n ? "meh" : "hmm")}</div>
        ${m.results.map(x => `<div class="row ${x.r.pass ? "ok" : "bad"}"><span class="mi">${x.r.pass ? "check_circle" : "cancel"}</span><div class="body">${esc(x.bit.title)}${x.r.pass ? "" : ` <span class="muted">${x.r.empty ? "nothing heard" : esc(x.r.checks.filter(c => !c.ok).map(c => c.label.toLowerCase()).join(", "))}</span>`}</div></div>`).join("")}
        ${aiBlock(m.read, o => `<p class="cap">Where this is headed</p><p>${esc(o.read || "")}</p>${o.weakest ? `<p class="cap">Weakest</p><p>${esc(o.weakest)}</p>` : ""}${o.next ? `<p class="cap">Drill next</p><p>${esc(o.next)}</p>` : ""}`)}
        <div class="actions" style="margin-top:var(--space-5)"><button type="button" class="ds-button is-primary" id="d-mock"><span class="mi">replay</span> Another five</button>${m.read ? "" : aiBtn("d-mockread", "How did that go?", "the five questions and what you said")}<button type="button" class="ds-button" id="d-endmock">Back to Drill</button></div></div>`;
    }
    if (this.phase === "ask") stage = `<div class="stage"><button type="button" class="micbtn" id="d-start" aria-label="Answer"><span class="mi fill">mic</span></button>
        <p class="hint">Hear the question, say your answer, stop talking.</p>
        <div class="actions"><button type="button" class="ds-button" id="d-peek"><span class="mi">visibility</span> Peek</button>${hasStories ? `<button type="button" class="ds-button" id="d-deeper"><span class="mi">subdirectory_arrow_right</span> ${s ? "Next story" : "Go deeper"}</button>` : ""}${s ? "" : `<button type="button" class="ds-button" id="d-mock"><span class="mi">timer_play</span> Mock five</button>`}<button type="button" class="ds-button is-minimal" id="d-skip">Skip</button></div></div>`;
    else if (this.phase === "asking") stage = `<div class="stage"><button type="button" class="micbtn" id="d-skipask" aria-label="Answer now"><span class="mi fill">hearing</span></button><p class="hint">Listen to the question. Press to answer now.</p></div>`;
    else if (this.phase === "listening") stage = `<div class="stage"><button type="button" class="micbtn live" id="d-stop" aria-label="Done"><span class="mi fill">stop</span></button>
        <div class="timer" id="drill-timer">0</div><div class="transcript" id="drill-live">Listening</div><p class="hint">A pause ends it.</p></div>`;
    else if (r.empty) stage = `<div class="stage"><div class="row bad"><span class="mi">mic_off</span><div class="body">${micError ? MIC_MSG[micError] || micError : "Nothing heard. Answer after the question ends, or check the mic icon in the address bar."}</div></div>
        <div class="actions"><button type="button" class="ds-button is-primary" id="d-again"><span class="mi">replay</span> Again</button><button type="button" class="ds-button is-minimal" id="d-next">Next</button></div></div>`;
    else { const anchorsHit = Core.coverage(t, this.text(), S.strict);
      stage = `<div class="verdict"><div class="display">${r.pass ? "Clean." : "Again."}</div>${s && !s.sid ? "" : `<span class="ds-pill ${r.pass ? "is-ready" : "is-going"}">${nClean} of 3 clean</span>`}${anchorsHit.length ? `<span class="ds-pill is-plain">${anchorsHit.filter(x => x.ok).length} of ${anchorsHit.length} key phrases</span>` : ""}</div>
        <div class="checks">${r.checks.map(c => `<div class="row ${c.ok ? "ok" : "bad"}"><span class="mi">${c.ok ? "check_circle" : "cancel"}</span><div class="body">${c.label}${c.detail ? ` <span class="muted">${esc(c.detail)}</span>` : ""}</div></div>`).join("")}</div>
        <div class="two"><div><p class="cap">You said</p><div class="said">${esc(this.text())}</div></div>
        <div><p class="cap">${s ? (s.sid ? "The story" : "The question") : "Your answer"}</p>${s && s.id === "followup" ? `<div>${esc(s.asks[0])}</div>` : `<div class="say"><div class="opener">${mark(t.opener)}</div>${t.body ? `<div class="then">${mark(t.body)}</div>` : ""}${t.truth ? `<div class="truth">${esc(t.truth)}</div>` : ""}${t.exit !== "" ? `<div class="then">${esc(DATA.exit)}</div>` : ""}</div>`}<div class="anchors">${anchorsHit.map(x => `<span class="ds-pill ${x.ok ? "hit" : "miss"}">${mark(x.a)}</span>`).join("")}</div></div></div>
        ${m ? `<p class="muted" style="margin-top:var(--space-4)">Mock ${m.results.length} of ${m.n}. Next question in a moment. <button type="button" class="ds-button is-minimal is-small" id="d-endmock">Stop the mock</button></p>` :
        `${aiBlock(this.coach, o => `<p class="cap">Coach</p><p>${esc(o.note || "")}</p>${o.followup ? `<p class="cap">They might ask next</p><div class="followq">${esc(o.followup)}</div><div class="actions"><button type="button" class="ds-button is-primary" id="d-follow"><span class="mi">mic</span> Answer it</button></div>` : ""}`)}
        <div class="actions" style="margin-top:var(--space-5)"><button type="button" class="ds-button is-primary" id="d-again"><span class="mi">replay</span> Again</button>${this.coach ? "" : aiBtn("d-coach", "Coach me", "the question, your prepared answer and what you said")}<button type="button" class="ds-button" id="d-peek"><span class="mi">visibility</span> Peek</button>${hasStories ? `<button type="button" class="ds-button" id="d-deeper"><span class="mi">subdirectory_arrow_right</span> ${s ? "Next story" : "Go deeper"}</button>` : ""}<span class="spacer"></span><button type="button" class="ds-button" id="d-next">Next</button></div>`}`; }
    return `<div class="ask"><div class="pill-row">${lv === "hard" && !graded ? "" : kind(b, s)}${m ? `<span class="ds-pill is-info" style="margin-left:auto">Mock ${Math.min(m.results.length + 1, m.n)} of ${m.n}</span>` : ""}</div>
        ${q}${!s && !this.mock && todo().some(r => r.id === b.id) ? `<p class="fromcall"><span class="mi">call</span> From your last call: ${esc(todoNote(todo().find(r => r.id === b.id)))}. A clean pass clears it.</p>` : ""}${revealed && (graded || lv !== "hard") ? decode(t.real, graded ? (r.empty ? "what" : r.pass ? "meh" : "unimpressed") : "live", held) : ""}${revealed && !graded && lv === "easy" && !this.mock ? (s ? hint(t) : endHint(t)) : ""}</div>
      <div class="pair">${revealed && !graded && lv === "easy" && !this.mock && !s ? sayHtml({ bit: b }, true) : ""}<div class="ds-card mic-card">${stage}</div></div>${dots(b.id)}`;
  },
};
// Levels: start on Easy, end on Hard, which is how the real call feels. After an answer is graded, every level shows everything.
const LEVELS = [["easy", "Easy", "The question, what they mean, and the card you'll see in Live"], ["medium", "Medium", "The question and what they mean"], ["hard", "Hard", "Just the question, like the real call"]];
const level = () => store.get("level") || "easy";
const levelPicker = () => `<div class="ds-segmented" role="group" aria-label="Level">${LEVELS.map(([v, l, d]) => `<button type="button" data-level="${v}" aria-pressed="${level() === v}" title="${d}">${l}</button>`).join("")}</div>`;
// The hint: a memory jog, not the answer. Two or three key phrases and the story it comes from.
// Easy also shows how to stop. The line changes with each question, so no one phrase turns into a tic.
const endHint = t => { if (t.exit === "") return ""; const x = Core.exits(DATA.exit); return `<div class="hintline"><span class="mi">flag</span><span><span class="muted">End on</span> ${esc(x[drill.asked % x.length])}</span></div>`; };
function hint(t) {
  const a = anchors(t).slice(0, 3), sid = (t.proof || []).find(x => STORY[x]);
  const end = endHint(t);
  if (!a.length && !sid) return end;
  return `<div class="hintline"><span class="mi">lightbulb</span><span>${a.map(esc).join('<span class="sep"> · </span>')}${sid ? `${a.length ? '<span class="sep"> · </span>' : ""}<span class="muted">from ${esc(STORY[sid].title)}</span>` : ""}</span></div>${end}`;
}
function drillView() { if (!drill.bit) drill.next(); return `<div class="page">${pageHead("Drill", levelPicker())}${noMic()}<div class="stack" id="drill">${drill.html()}</div></div>`; }
function peek() { const s = drill.story; openDlg(s ? s.title : drill.bit.title, "Peek, then say it without looking.", s ? `${strip(s)}<div class="script">${mark(s.opener)}</div>${lbl("Exit", esc(DATA.exit), "script")}` : `<p class="muted small">This is the card Live shows on the call.</p>${sayHtml({ bit: drill.bit })}`, null); }

// ---------- Map: every bit by cluster, status at a glance, click to read. ----------
function mapView() {
  const cards = CL.map(c => {
    let rows;
    if (c.id === "rapport") rows = POST.rapport.map((r, i) => `<button type="button" class="item" data-rap="${i}"><span class="mi">person</span><span class="t">${esc(r.who)}<small>${esc(r.fact)}</small></span></button>`);
    else rows = BITS.filter(b => b.cluster === c.id).map(b => `<button type="button" class="item" data-bit="${b.id}">${b.drill === false ? `<span class="mi">format_quote</span>` : `<i class="dot s${status(b.id)}"></i>`}<span class="t">${esc(b.title)}<small>${b.starter ? "Still the sample's. Edit it to make it yours." : b.drill !== false && Core.openerWords(b) > Core.OPENER_MAX ? `<span class="long">Opener is ${Core.openerWords(b)} words. Trim it to about ${Core.OPENER_MAX}.</span>` : esc(b.drill === false ? b.opener : b.real)}</small></span></button>`);
    if (c.id === "ask") rows.push(...POST.questions.map(q => `<button type="button" class="item" data-bit="close"><span class="mi">help</span><span class="t"><small style="white-space:normal">${esc(q)}</small></span></button>`));
    const mine = drillable.filter(b => b.cluster === c.id), n = mine.filter(b => status(b.id) === 2).length;
    return `<section class="ds-card cluster"><header>${badge(c)}<h3>${esc(c.name)}</h3>${mine.length ? `<span class="n">${n} of ${mine.length} ready</span>` : ""}</header>${rows.join("")}</section>`;
  });
  const legend = `<div class="legend"><span><i class="dot"></i> not started</span><span><i class="dot s1"></i> in progress</span><span><i class="dot s2"></i> ready</span></div>`;
  // Fixed columns (cluster.col in content.json): every cluster lives in the same column every time, stacked tight. Same place beats packed.
  const cols = [[], [], [], []]; CL.forEach((c, i) => cols[Math.min(c.col || 0, 3)].push(cards[i]));
  const newBit = `${POST.req ? `<button type="button" class="ds-button is-small" id="m-req"><span class="mi">description</span> Job posting</button>` : ""}<button type="button" class="ds-button is-small" id="m-newbit"><span class="mi">add</span> New answer</button>`;
  return `<div class="page wide">${pageHead("Map", legend + newBit)}<div class="grid">${cols.map(col => `<div class="col">${col.join("")}</div>`).join("")}</div></div>`;
}
function showRapport(i) {
  const r = POST.rapport[i];
  openDlg(r.who, "Rapport", `${lbl("True", esc(r.fact))}${lbl("Use", esc(r.use), "script")}<div class="proof">Source: ${esc(r.src)}</div>`, null);
}

// ---------- Live: one light. Green while you talk, amber at 40s, red at 60s, STOP on an inside-voice phrase. ----------
const live = {
  on: false, answering: 0, rec: null, t0: 0, lastHeard: 0, text: "", heard: "", timer: null, stopUntil: 0, cue: null, restart: null, turns: [], report: "", feed: [], shown: 0,
  start() {
    if (!SR || this.on) return; this.on = true; this.answering = 0; this.theirs = ""; this.t0 = 0; this.text = ""; this.heard = ""; this.turns = []; this.report = ""; this.cue = null; this.feed = []; this.shown = 0; this.view = null; this.held = false; this.at = -1; this.painted = ""; this.reported = null; this.tr = Core.tracker(drillable, { company: POST.company, stories: STORY });
    const n = $("#now"), e = $("#earlier"); if (n) n.innerHTML = beforeCall(); if (e) e.innerHTML = "";
    holdMic();
    // Recognition ends on its own every so often; re-arm it, but not while the tab is hidden, and not forever if it dies at once (five quick ends = give up).
    let ends = [];
    const arm = () => { if (!this.on) return; this.rec = listener((f, i) => this.hear(f, i), () => { this.rec = null; if (!this.on) return; if (micError) { this.stop(); this.paint(); return; }
      const now = Date.now(); ends = ends.filter(t => now - t < 3000).concat(now); if (ends.length >= 5) { micError = "unavailable"; this.stop(); this.paint(); return; }
      if (!document.hidden) this.restart = setTimeout(arm, 250); }); try { this.rec.start(); } catch (e) {} };
    this.arm = arm; arm(); this.timer = setInterval(() => this.paint(), 150); this.paint();
  },
  stop() { const was = this.on; this.on = false; clearTimeout(this.restart); clearInterval(this.timer); if (this.rec) { const r = this.rec; this.rec = null; try { r.stop(); } catch (e) {} } this.endTurn(); this.t0 = 0; if (was) this.due = this.review(); this.report = summary(this.turns, this.due || []); this.paint(); this.coverage(); },
  // The cards that didn't land go to Drill. An answer that came up again and landed this time comes off the list.
  review() { if (!this.feed) return []; const seen = new Set(this.feed.filter(i => i.bit).map(i => i.bit.id)), rows = Core.review(this.feed, this.turns, i => i.story ? storyOf(i.story) : i.bit, S.strict);
    if (seen.size) store.set(pk("review"), todo().filter(r => !seen.has(r.id)).concat(rows)); return rows; },
  endTurn() { if (this.t0 && this.text.trim()) this.turns.push({ text: this.text.trim(), secs: (this.lastHeard - this.t0) / 1000, at: this.t0 }); this.text = ""; },
  hear(finals, interim) {
    const now = Date.now(), said = (finals.join(" ") + " " + interim).trim(); if (!said) return;
    // One card per question. While the question is being asked, the card captions it (and re-matches on the whole question, so it lands on the right answer).
    // The first pause ends the question and starts your turn: no new cards for at least 8 seconds, and then only after you pause, so your own answer can't start one.
    // ponytail: the mic can't tell who's talking. A question asked with no pause after your answer waits for your next pause; a pause-free run-on answer can leak into the caption.
    // With Hear the call on, questions come only from the call's audio (live.their), and the mic only drives the light.
    const mic = !hearCall.on, gap = now - this.lastHeard, last = this.feed[this.feed.length - 1];
    if (mic && last && last.open && (gap > 1000 || now - last.at > 6000)) { this.close(last); this.answering = now; }
    if (this.answering && (!mic || gap > 1200 && now - this.answering > 8000)) this.answering = 0;
    if (!this.t0 || now - this.lastHeard > 2500) { this.endTurn(); this.t0 = now; }
    this.lastHeard = now;
    const fresh = finals.join(" ") + " " + interim;
    if (BANNED.some(b => b.re.test(fresh))) this.stopUntil = now + 2500;
    const open = () => { const x = this.feed[this.feed.length - 1]; return x && x.open ? x : null; };
    // Finished phrases only: a caption that is still changing never brings up a card. With Hear the call on, the mic is you, and a question of yours holds the cards.
    for (const f of finals) { this.text += " " + f; if (!mic) this.tr.mine(f); else if (!open() && !this.answering) this.route(f); }
    const top = mic && open(); if (top) top.q = (this.text + " " + interim).trim().split(/\s+/).slice(-25).join(" ");
    this.heard = said.split(/\s+/).slice(-12).join(" ");
  },
  // Core.tracker decides: a card when they ask you something or describe a need you have an answer for, and each answer once.
  route(f) {
    // A follow-up on the current card: add the story behind it (next proof ID each time), instead of a new bit.
    if (this.cue && Core.isFollowup(f, FOLLOW)) { const ids = this.cue.proof.filter(x => STORY[x]); if (ids.length) { const n = this.feed.filter(x => x.story && x.bit.id === this.cue.id).length; const sid = ids[n % ids.length]; const last = this.feed[this.feed.length - 1]; if (!(last && last.story === sid)) this.add({ bit: this.cue, story: sid }); return; } }
    const c = this.tr.their(f); if (!c) return;
    if (!c.bit) { this.cue = storyOf(c.story); return this.add({ bit: this.cue, story: c.story, lead: true }); }  // no answer fits, a story does
    // Asked again: if its card is still on screen, leave it. If another card has taken its place, bring it back.
    if (c.again) { this.cue = c.bit; const on = this.feed[this.feed.length - 1]; if (on && !on.story && on.bit.id === c.bit.id) return; }
    // They named something the answer doesn't open with: the card leads with the story about it.
    if (c.story) { this.cue = c.bit; return this.add({ bit: c.bit, story: c.story, lead: true }); }
    return this.add({ bit: c.bit });
  },
  add(o) { const item = Object.assign({ at: Date.now(), open: true, q: "", alts: [] }, o); if (!o.story) { this.cue = o.bit; this.tr.state.shown.add(o.bit.id); } const prev = this.feed[this.feed.length - 1], follow = this.view == null || this.held; this.feed.push(item);
    // Two questions in one breath: the first card stays up and the second waits in the row. The card after that takes over as usual.
    if (follow) { if (prev && !this.held && item.at - prev.at < 12000) { this.view = this.feed.length - 2; this.held = true; } else { this.view = null; this.held = false; } }
    return item; },
  // A question ends: lock its caption and offer the two runners-up, in case it landed on the wrong answer.
  close(item) { item.open = false; item.alts = item.story ? [] : this.tr.score(item.q).filter(x => x.n >= 1 && x.b.id !== item.bit.id).slice(0, 2).map(x => x.b); item.altsDirty = true; },
  // "Not it?": swap the card to a runner-up. The one it was becomes a runner-up.
  swap(btn) {
    const d = btn.closest(".feeditem"), item = this.feed.find(x => x.el === d), b = bitById[btn.dataset.alt]; if (!item || !b) return;
    item.alts = [item.bit, ...item.alts.filter(x => x.id !== b.id)].slice(0, 2); item.bit = b; item.story = null;
    if (item === this.feed[this.feed.length - 1]) this.cue = b;
    d.innerHTML = cardHtml(item); item.qShown = item.q; pipShow(d);
  },
  // N, or the New question button: they've asked something new. Ends your turn and tries the last words heard; otherwise the next question gets the card.
  newQuestion() {
    if (!this.on) return; const last = this.feed[this.feed.length - 1]; if (last && last.open) this.close(last);
    this.answering = 0; this.cue = null;
    const best = !hearCall.on && Core.route(this.heard, drillable);
    if (best) this.add({ bit: best, q: this.heard }); else toast("Listening for the next question", "info");
    this.painted = ""; this.paint();
  },
  // What the interviewer said, from the call's own audio (Hear the call). Text still changing only shows under the light; a finished stretch can bring up a card.
  their(text, final) {
    if (!this.on || /^\s*[\[(*]/.test(text) || Core.words(text).length < 2) return;  // [BLANK_AUDIO], (music), a lone "you"
    this.theirs = text.split(/\s+/).slice(-12).join(" ");
    if (!final) return;
    const n = this.feed.length; this.route(text);
    if (this.feed.length > n) { const item = this.feed[n]; item.q = (text.match(/[^.?!]+[.?!]*\s*$/) || [text])[0].trim(); this.close(item); }
  },
  paint() {
    const el = $("#light"); if (!el) return;
    const now = Date.now(), talking = this.t0 && now - this.lastHeard < 2500, s = talking ? (now - this.t0) / 1000 : 0;
    let cls = "idle", txt = this.on ? "Listening" : "Off";
    if (now < this.stopUntil) { cls = "stop"; txt = "STOP"; }
    else if (talking) { cls = s > S.overAt ? "over" : s > S.warnAt ? "warn" : "go"; txt = s.toFixed(0); }
    // Write to the DOM only when something changed: this runs every 150ms for the length of a call.
    const key = cls + "|" + txt + "|" + this.on + "|" + this.heard + "|" + micError + "|" + !!this.answering + "|" + this.theirs;
    if (key !== this.painted) { this.painted = key;
      el.className = "light " + cls; el.textContent = txt;
      announce(cls === "stop" ? "Stop. Inside voice." : cls === "over" ? "Over time." : cls === "warn" ? "Forty seconds." : cls === "idle" && this.on ? "Listening." : "");
      const mb = $("#mic-banner"); if (mb) mb.innerHTML = micBanner();
      const b = $("#l-toggle"); if (b) { b.innerHTML = this.on ? `<span class="mi">stop</span> Stop` : `<span class="mi">mic</span> Start`; b.className = "ds-button is-big " + (this.on ? "is-stop" : "is-primary"); }
      const h = $("#heard"); if (h) h.textContent = !this.on ? "" : hearCall.on ? (this.theirs ? "They said: " + this.theirs : "Listening to the call") : this.answering ? "Your turn. Listening for the next question after you pause." : this.heard ? "Heard: " + this.heard : "Listening for a question";
      pipPaint(cls, txt);
    }
    // One card on screen. A new one takes its place, unless you've stepped back to an earlier one: then it waits in the row below, marked new.
    const now$ = $("#now"), n = this.feed.length; let fresh = false;
    if (now$) { while (this.shown < n) { const item = this.feed[this.shown++]; const d = document.createElement("div"); d.className = "feeditem"; d.hidden = true; d.innerHTML = cardHtml(item); item.el = d; now$.appendChild(d); fresh = true; }
      const at = this.view == null ? n - 1 : this.view;
      if (n && (fresh || at !== this.at)) { this.at = at; this.feed.forEach((x, i) => { x.el.hidden = i !== at; });
        $("#earlier").innerHTML = this.feed.map((x, i) => `<button type="button" class="ds-button is-small crumb${i > at && this.view != null ? " is-new" : ""}" data-card="${i}"${i === at ? ' aria-current="true"' : ""}>${glyph(x.bit)}${esc(x.story ? STORY[x.story].title : x.bit.title)}</button>`).join("");
        pipShow(this.feed[at].el); }
      const w = $("#earlier-wrap"); if (w) w.hidden = n < 2; }
    const top = this.feed[n - 1], seen = top && top === this.feed[this.at];
    if (top && top.el && top.rebuild) { top.rebuild = false; top.el.innerHTML = cardHtml(top); top.qShown = top.q; if (seen) pipShow(top.el); }
    else if (top && top.el && top.qShown !== top.q) { top.qShown = top.q; top.el.querySelector(".q").textContent = top.q; if (seen) pipShow(top.el); }
    if (top && top.el && top.altsDirty) { top.altsDirty = false; top.el.querySelector(".alts").outerHTML = altsHtml(top); }
    const e = $("#feed-empty"); if (e && e.hidden !== this.feed.length > 0) e.hidden = this.feed.length > 0;
    const r = $("#l-score"); if (r && this.reported !== this.report) { this.reported = this.report; r.innerHTML = this.report; if (this.report) r.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "end" }); }
  },
  // Left and right arrows, or a click in the row of cards. Stepping onto the newest card goes back to following new ones.
  go(i) { if (!this.feed.length) return; i = Math.max(0, Math.min(this.feed.length - 1, i)); this.view = i === this.feed.length - 1 ? null : i; this.held = false; this.paint(); },
  // After Stop: for each card, the answer is what was said between that card and the next. Mark each anchor said or missed.
  coverage() {
    this.feed.forEach((item, i) => {
      const said = Core.saidAfter(this.feed, i, this.turns);
      const tgt = item.story ? storyOf(item.story) : item.bit, as = Core.coverage(tgt, said, S.strict);
      if (!item.el || !as.length) return; const miss = as.filter(x => !x.ok).map(x => Core.plain(x.a));
      item.el.querySelector(".say").insertAdjacentHTML("beforeend", `<div class="cover">${said ? `Said ${as.length - miss.length} of ${as.length} key phrases.${miss.length ? " Missed: " + esc(miss.join(", ")) + "." : ""}` : "No answer heard after this one."}</div>`);
    });
  },
};
const altsHtml = item => `<div class="alts">${item.alts && item.alts.length ? `<span class="muted">Not it?</span>${item.alts.map(b => `<button type="button" class="ds-button is-small" data-alt="${b.id}">${esc(b.title)}</button>`).join("")}` : ""}</div>`;
const cardHtml = item => `<div class="ask"><div class="q">${esc(item.q || "")}</div>${altsHtml(item)}</div>${sayHtml(item)}`;
function sayHtml(item, bare) {
  // A lead card: the story's first sentence is the line to read, the rest of the story waits behind More.
  if (item.lead) { const st = STORY[item.story], [first, ...rest] = st.say.split(/(?<=[.?!])\s+/);
    return `<div class="ds-card say">${bare ? "" : kind(item.bit, item.bit.sid ? null : st)}<div class="opener">${mark(first)}</div><details class="more"><summary>More</summary><p class="meant"><span class="cap">They mean</span> ${esc(item.bit.real)}</p>${rest.length ? `<div class="then">${mark(rest.join(" "))}</div>` : ""}</details></div>`; }
  const t = item.story ? storyOf(item.story) : item.bit, s = item.story && STORY[item.story], behind = STORY[(t.proof || []).find(x => STORY[x])];
  // One thing to read: the opening line. The rest waits behind More (M). The key phrases come back after Stop, marked said or missed.
  return `<div class="ds-card say">${bare ? "" : kind(item.bit, s)}<div class="opener${s ? " story" : ""}">${mark(t.opener)}</div>${t.id === "close" ? `<ol class="qs">${POST.questions.map(q => `<li>${esc(q)}</li>`).join("")}</ol>` : ""}
    <details class="more"><summary>More</summary><p class="meant"><span class="cap">They mean</span> ${esc(t.real)}</p>${t.body ? `<div class="then">${mark(t.body)}</div>` : ""}${t.truth ? `<div class="truth">${esc(t.truth)}</div>` : ""}${!s && behind ? `<div class="behind"><span class="cap">If they say "tell me more"</span><div><b>${esc(behind.title)}</b>: ${esc(behind.db.Result || Core.plain(behind.say).split(/(?<=\.)\s/)[0])}</div></div>` : ""}</details></div>`;
}
// Floating window (document picture-in-picture, Edge and Chrome): the light and the newest card over the video call.
let pipWin = null;
async function floatLive() {
  if (pipWin) { pipWin.close(); return; }
  if (!window.documentPictureInPicture) { toast("This browser can't float a window. Use Edge or Chrome.", "critical"); return; }
  pipWin = await documentPictureInPicture.requestWindow({ width: 380, height: 340 });
  for (const s of document.querySelectorAll("style, link[rel=stylesheet]")) { const c = s.cloneNode(true); if (s.href) c.href = s.href; pipWin.document.head.appendChild(c); }
  pipWin.document.documentElement.dataset.theme = document.documentElement.dataset.theme;
  pipWin.document.body.innerHTML = `<div class="pip"><div class="pip-top"><div class="light idle" id="pip-light">Off</div><div class="q" id="pip-q">The card shows here.</div></div><div class="pip-card say" id="pip-card"></div></div>`;
  const last = live.feed[live.at]; if (last && last.el) pipShow(last.el);
  pipWin.addEventListener("pagehide", () => { pipWin = null; const b = $("#l-float"); if (b) b.classList.remove("is-on"); });
  const b = $("#l-float"); if (b) b.classList.add("is-on");
}
function pipPaint(cls, txt) { if (!pipWin) return; const l = pipWin.document.getElementById("pip-light"); if (l) { l.className = "light " + cls; l.textContent = txt; } }
// The light and the question share one slim row, so the card gets the window's full width.
function pipShow(cardEl) {
  if (!pipWin) return; const c = pipWin.document.getElementById("pip-card"), q = pipWin.document.getElementById("pip-q"), say = cardEl.querySelector(".say"); if (!c || !say) return;
  q.textContent = (cardEl.querySelector(".q") || {}).textContent || "";
  if (c.innerHTML === say.innerHTML) return; c.innerHTML = say.innerHTML; c.scrollTop = 0; if (!REDUCED) c.animate([{ opacity: .35 }, { opacity: 1 }], 250);
}
// ---------- Hear the call: the interviewer's audio from the shared call tab, transcribed on this computer (src/hear-worker.js). ----------
// Questions then come only from them, so your own answer can't start a card. The model downloads once; the audio never leaves this machine.
// On calls: Auto (the default) reads the default audio output's name, Speakers or Headphones are set by hand in Settings.
let autoOut = { mode: "speakers", label: "" };
async function guessOutput() {
  try { const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === "audiooutput"), o = d.find(x => x.deviceId === "default") || d[0];
    if (o && o.label) autoOut = { mode: Core.isHeadphones(o.label) ? "headphones" : "speakers", label: o.label.replace(/^Default - /, "") }; } catch (e) {}
  paintHear();
}
const output = () => store.get("output") === "speakers" || store.get("output") === "headphones" ? store.get("output") : autoOut.mode;
const hearCall = {
  on: false, worker: null, ready: false, stream: null, ctx: null, buf: [], speaking: false, quiet: 0, busy: false, sent: 0, id: 0, status: "",
  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return toast("This browser can't share a tab's audio. Use Chrome or Edge on a computer.", "critical");
    if (!store.get("hearseen") && !await ask("Share the call's tab", "Pick the tab your call is in (Meet, Zoom or Teams in the browser) and keep \"Also share tab audio\" on. For the Zoom or Teams app, pick Entire screen and turn on \"Also share system audio\". Only the sound is used, and it's transcribed on this computer. The first time, a speech model of about 100 MB downloads.", "Choose the tab")) return;
    store.set("hearseen", 1);
    let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: "include", selfBrowserSurface: "exclude" }); } catch (e) { return; }
    const track = s.getAudioTracks()[0];
    if (!track) { s.getTracks().forEach(x => x.stop()); return toast("No sound came through. Share again and keep \"Also share tab audio\" on.", "critical"); }
    this.stream = s; this.on = true; track.onended = () => this.stop();
    if (!this.worker) {
      this.worker = new Worker("src/hear-worker.js", { type: "module" }); this.status = "Getting the speech model ready";
      this.worker.onmessage = e => this.msg(e.data);
      this.worker.onerror = () => { this.status = "The speech model didn't load. Check the connection, then try again."; this.worker = null; this.stop(); };
      this.worker.postMessage({ type: "load" });
    }
    this.ctx = new AudioContext({ sampleRate: 16000 });
    const src = this.ctx.createMediaStreamSource(new MediaStream([track])), node = this.ctx.createScriptProcessor(2048, 1, 1), mute = this.ctx.createGain();
    mute.gain.value = 0; node.onaudioprocess = e => this.frame(e.inputBuffer.getChannelData(0));
    src.connect(node); node.connect(mute); mute.connect(this.ctx.destination);  // the processor only runs when it reaches the speakers; the gain keeps it silent
    paintHear();
  },
  stop() { this.on = false; if (this.stream) this.stream.getTracks().forEach(x => x.stop()); this.stream = null; if (this.ctx) this.ctx.close(); this.ctx = null; this.buf = []; this.speaking = false; if (this.ready) this.status = ""; paintHear(); },
  // ponytail: a loudness gate, not a voice detector. Music or a noisy room in the call can hold it open; the 12-second cap cuts it.
  frame(x) {
    let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    const now = Date.now(); if (Math.sqrt(e / x.length) > 0.01) { if (!this.speaking) { this.speaking = true; this.buf = []; } this.quiet = now; }
    if (!this.speaking) return;
    this.buf.push(new Float32Array(x)); const secs = this.buf.length * x.length / 16000;
    if (now - this.quiet > 700 || secs > 12) { this.send(true); this.speaking = false; }
    else if (secs > 1 && !this.busy && now - this.sent > 1200) this.send(false);  // a caption while they're still talking
  },
  send(final) {
    if (!this.ready || !this.buf.length) return;
    const a = new Float32Array(this.buf.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of this.buf) { a.set(b, o); o += b.length; }
    this.busy = true; this.sent = Date.now(); this.worker.postMessage({ type: "audio", id: ++this.id, audio: a, final }, [a.buffer]);
  },
  msg(m) {
    if (m.type === "progress") this.status = `Downloading the speech model, ${Math.round(100 * m.loaded / m.total)}%`;
    else if (m.type === "ready") { this.ready = true; this.status = ""; }
    else if (m.type === "text") { if (m.id === this.id) this.busy = false; live.their(m.text, m.final); return; }
    else if (m.type === "error") { this.busy = false; if (!this.ready) { this.status = "The speech model didn't load. Check the connection, then try again."; this.worker.terminate(); this.worker = null; this.stop(); } }
    paintHear();
  },
};
function paintHear() {
  const b = $("#l-hear"); if (b) { b.classList.toggle("is-on", hearCall.on); b.innerHTML = `<span class="mi">${hearCall.on ? "hearing" : "headphones"}</span> ${hearCall.on ? "Hearing the call" : "Hear the call"}`; }
  const s = $("#hear-status"); if (s) s.textContent = hearCall.status;
  const c = $("#call-banner"); if (c) c.innerHTML = output() === "headphones" && !hearCall.on ? `<div class="ds-card banner"><div class="row" style="align-items:center"><span class="mi">headphones</span><div class="body">${store.get("output") === "headphones" ? "" : `Auto guessed headphones (${esc(autoOut.label)}). `}With headphones, the mic can't hear the interviewer, so questions won't bring up cards. Turn on Hear the call. The light and the timer work either way.</div><button type="button" class="ds-button is-small is-primary" data-hear="1">Hear the call</button></div></div>` : "";
}
function liveView() {
  // Drill's layout, mirrored: the question and its decode on top, the light where Drill's mic is, the earlier questions below.
  return `<div class="page">${pageHead("Live", `<button type="button" class="ds-button is-small" id="l-hear" title="Share the call's tab so Live hears the interviewer directly. Transcribed on this computer."></button><button type="button" class="ds-button is-small${pipWin ? " is-on" : ""}" id="l-float" title="Float the light and the newest card over the video call"><span class="mi">picture_in_picture_alt</span> Float</button>`)}${noMic()}<div id="mic-banner">${micBanner()}</div><div id="call-banner"></div>
    <div class="stack"><div id="now">${beforeCall()}</div>
    <div class="ds-card livecard"><div class="light idle" id="light">Off</div><div class="livemid"><div class="heard" id="heard"></div><p class="hint">Exit line: ${esc(DATA.exit)}</p><p class="hint" id="hear-status" role="status"></p></div>
      <button type="button" class="ds-button" id="l-new" title="They asked a new question. Shortcut: N"><span class="mi">add_comment</span> New question</button>
      <button type="button" class="ds-button is-big is-primary" id="l-toggle"><span class="mi">mic</span> Start</button></div>
    <div id="l-score" class="session"></div>
    <div id="earlier-wrap" hidden><h4 class="sec">Cards on this call</h4><div class="crumbs" id="earlier"></div></div></div></div>`;
}
// Before the call: shown while Live is idle and the feed is empty. The kill question, the three numbers, rapport, the exit line.
// The round of the call: what that interviewer is checking, and which groups of answers to drill first. People are kept per round.
const ROUNDS = {
  screen: ["Recruiter screen", "Are you a real fit, in the pay range, and easy to pass along? Keep answers short. Have your pay number ready.", ["me", "why", "comp"]],
  manager: ["Hiring manager", "Can you do this job, and will you make their life easier? Go deep on the work, with numbers.", ["craft", "team", "soft"]],
  panel: ["Panel", "Would they want to work with you? Each person has one concern. Use their names and answer the whole room.", ["team", "soft", "craft"]],
  exec: ["Executive", "Do you think at the level of the business? Lead with outcomes and money. Keep it short and ask one sharp question.", ["why", "craft", "ask"]] };
const people = () => POST.rapport.filter(r => !r.round || !POST.round || r.round === POST.round);
const peopleHtml = () => { const by = {}; for (const r of people()) (by[r.who] = by[r.who] || []).push(r);
  return Object.entries(by).map(([who, rows]) => `<div class="who"><b>${esc(who)}</b>${rows.map(r => `<div>${esc(r.fact)}${r.use ? ` <span class="muted">${esc(r.use)}</span>` : ""}</div>`).join("")}</div>`).join(""); };
const whoPrompt = profile => `A job candidate is about to be interviewed by this person. From the person's LinkedIn profile, pick up to three true things worth knowing before the call.
Return ONLY JSON: {"who": "their name, no titles", "title": "their job title and company", "points": [{"fact": "one thing from the profile, under 15 words", "use": "how the candidate could bring it up, or what it says about what this person will care about. One plain sentence."}]}
Rules: use only what the profile says. Never guess what the person is like. Claim something in common only when the candidate's stories show it. No flattery. Write "use" to the candidate, as "you". ${STYLE}
THE CALL: ${(ROUNDS[POST.round] || ["Interview"])[0]} for ${POST.role} at ${POST.company}
THE CANDIDATE'S STORIES:
${Object.values(STORY).map(x => `${x.title}. ${x.say || ""}`).join("\n").slice(0, 6000)}
PROFILE:
${profile.slice(0, 8000)}`;
// Add an interviewer from their LinkedIn profile saved as a PDF. With AI: up to three talking points. Without: their name and headline, for the person to add to.
async function addWho(f, btn) {
  const meta = {}; let text; try { text = await fileText(f, meta); } catch (x) { return toast(x.message, "critical"); }
  const ls = text.split("\n").map(x => x.trim()).filter(Boolean), at = ls.indexOf(meta.big), src = "LinkedIn profile", round = POST.round ? { round: POST.round } : {};
  let who = (meta.big || f.name.replace(/\.\w+$/, "")).replace(/,.*$/, "").trim(), rows = [{ who, fact: at >= 0 && ls[at + 1] || "On the call", use: "", src, ...round }], note = `Added ${who}. Add what you'd say in Edit.`;
  if (ai()) { const prompt = whoPrompt(text); if (!await aiOK("who", prompt)) return;
    btn.disabled = true; toast("Reading the profile, this takes a minute");
    try { const d = await aiJSON(prompt), pts = (d.points || []).filter(x => x && x.fact); who = String(d.who || who).trim();
      rows = [{ who, fact: String(d.title || rows[0].fact), use: "", src, ...round }, ...pts.slice(0, 3).map(x => ({ who, fact: String(x.fact), use: String(x.use || ""), src, ...round }))]; note = `Added ${who}. Read each line before you use it.`; }
    catch (x) { btn.disabled = false; return toast(x.message, "critical"); } }
  commit(p => { const P = p.postings[POST.id]; P.rapport = (P.rapport || []).filter(r => r.who !== who).concat(rows); }, btn, note) || toast("Not saved.", "critical");
}
function beforeCall() {
  const kill = POST.kill && bitById[POST.kill], close = bitById.close;
  const block = (icon, label, html) => `<div class="row"><span class="mi">${icon}</span><div class="body"><p class="cap">${label}</p>${html}</div></div>`;
  return `<div class="ds-card before" id="feed-empty"><h3>Before the call</h3>
    ${kill ? block("priority_high", "The kill question: " + esc(kill.asks[0]), `<div class="script">${mark(kill.opener)}</div>${kill.truth ? `<div class="truth">${esc(kill.truth)}</div>` : ""}`) : ""}
    ${close ? block("looks_3", "Three numbers", `<div class="script">${mark(close.opener)}</div>`) : ""}
    ${ROUNDS[POST.round] ? block("flag", ROUNDS[POST.round][0], `<div>${ROUNDS[POST.round][1]}</div>`) : ""}
    ${people().length ? block("handshake", "Who's on the call", peopleHtml()) : ""}
    ${block("stop", "The exit line", `<div class="script">${esc(DATA.exit)}</div>`)}
    <p class="muted" style="margin:var(--space-3) 0 0;font-size:var(--type-size-dense)">Press Start when the call connects. Each question that lands brings up its answer here, and "tell me more" brings up the story.</p></div>`;
}
// Session score, shown under the light after Stop. Turns longer than 15 words count as answers (the mic can't tell who's talking).
function summary(turns, due = []) {
  const s = Core.summary(turns, BANNED); if (!s && !due.length) return "";
  const next = due.length ? `<div class="row bad"><span class="mi">fitness_center</span><div class="body">Drill next: ${due.map(r => `${esc(bitById[r.id].title)} (${esc(todoNote(r))})`).join(", ")}.</div></div><div class="actions" style="margin-top:var(--space-4)"><button type="button" class="ds-button is-small is-primary" id="l-drill"><span class="mi">mic</span> Drill ${due.length === 1 ? "it" : "these"}</button></div>` : "";
  if (!s) return `<div class="ds-card"><h3>This session</h3>${next}</div>`;
  const row = (ok, text) => `<div class="row ${ok ? "ok" : "bad"}"><span class="mi">${ok ? "check_circle" : "cancel"}</span><div class="body">${text}</div></div>`;
  const q = t => `<q>${esc(t.first)}</q>`;
  return `<div class="ds-card"><h3>This session</h3>
    <div class="row"><span class="mi">timer</span><div class="body">${s.n} answers, longest ${s.longest.toFixed(0)}s.</div></div>
    ${row(!s.hits.length, s.hits.length ? "Inside voice: " + s.hits.map(h => `${esc(h.label)} &#215;${h.n} (&#8230;${esc(h.q)}&#8230;)`).join("; ") : "No inside-voice phrases.")}
    ${row(!s.long.length, s.long.length ? `${s.long.length} over 45 seconds: ` + s.long.map(t => `${q(t)} (${t.secs.toFixed(0)}s)`).join(", ") : "Every answer under 45 seconds.")}
    ${row(!s.noNum.length, s.noNum.length ? `${s.noNum.length} with no number up front: ` + s.noNum.map(q).join(", ") : "Every answer opened with a number.")}
    ${next}
    <div class="actions" style="margin-top:var(--space-4)"><button type="button" class="ds-button is-small" id="l-notes"><span class="mi">content_copy</span> Copy notes</button><span class="muted" id="l-notes-msg" style="font-size:var(--type-size-caption)"></span></div></div>`;
}
// Post-call notes: plain text for a journal or a thank-you draft. What landed, which anchors were missed, inside-voice phrases, long answers.
function notesText() {
  const s = Core.summary(live.turns, BANNED), d = new Date();
  const lines = [`Subtext notes, ${POST.name}, ${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`, ""];
  if (!live.feed.length) lines.push("No questions landed on a bit.");
  live.feed.forEach((item, i) => {
    const t = item.story ? storyOf(item.story) : item.bit, said = Core.saidAfter(live.feed, i, live.turns), cov = Core.coverage(t, said, S.strict);
    lines.push(`${i + 1}. ${item.story ? "Story: " + STORY[item.story].title : t.title}${cov.length ? ` (${cov.filter(x => x.ok).length} of ${cov.length} key phrases)` : ""}`);
    const miss = cov.filter(x => !x.ok).map(x => x.a); if (miss.length) lines.push(`   Missed: ${miss.join("; ")}`);
    if (!said) lines.push("   No answer heard.");
  });
  if (s) { lines.push("", `${s.n} answers, longest ${s.longest.toFixed(0)}s.`);
    if (s.hits.length) lines.push("Inside voice: " + s.hits.map(h => `${h.label} x${h.n}`).join(", "));
    if (s.long.length) lines.push(`Over ${S.bitMax}s: ` + s.long.map(t => `"${t.first}" (${t.secs.toFixed(0)}s)`).join(", "));
    if (s.noNum.length) lines.push("No number up front: " + s.noNum.map(t => `"${t.first}"`).join(", ")); }
  const due = todo(); if (due.length) lines.push("", "Drill next: " + due.map(r => `${bitById[r.id].title} (${todoNote(r)})`).join(", "));
  return lines.join("\n");
}
const HOW = ["An answer is 30 to 45 seconds: an opener with a number, two or three sentences, then the exit line. About a dozen answers cover an interview.",
  "Every question has a real question under it, and your answer goes to the real one. \"You've never run a team?\" means \"Can you run mine?\"",
  "Drill each answer out loud until it has three clean passes. Clean means a number in the opener, under the time limit, no inside-voice phrases, and ending on the exit line.",
  "Start on Easy, with what they mean and a hint showing. Then Medium, with what they mean only. Then Hard, with just the question, the way the real call feels.",
  "On the call, Live shows one card at a time with your opening line. More, or M, opens the rest. The left and right arrows move between cards. The light turns amber at 40 seconds, red at 60, and shows STOP on an inside-voice phrase.",
  "Live brings up a card when they ask you something, or describe a need you have an answer for. Each answer comes up once, and nothing comes up while they answer your questions. If a card is wrong, tap one of the two under the question. Press N when they ask something new.",
  "With headphones, turn on Hear the call and share the call's tab. Live then hears the interviewer directly, transcribed on this computer.",
  "Two lines work on any question: the exit line, and \"Do you want the two-sentence version or the story?\" If they cut in: \"Let me stop there.\"",
  "Every answer has a job story behind it. Go deeper drills the story. In Live, \"tell me more\" brings it up.",
  "A soft spot gets a true line. Say it once, plainly, then move on.",
  "After Stop, each card shows which key phrases you said and which you missed.",
  "Speech stays on this machine except for the browser's own transcription. Nothing is stored but your progress."];
const showHow = () => openDlg("How this works", "Subtext", `<div class="how">${HOW.map(h => `<div class="row"><span class="mi">arrow_right</span><div class="body">${esc(h)}</div></div>`).join("")}</div>`, null);
// ---------- Settings and keyboard help ----------
const KEYS = [["1 to 5", "Live, Drill, Map, Stories, Job"], ["Space", "Drill: answer, end, or go again"], ["Enter", "Drill: next question"], ["P", "Drill: peek"], ["N", "Live: they asked a new question"], ["Left, Right", "Live: move between cards"], ["M", "Live: more on this card"], ["Esc", "Stop a mock, close a dialog"], ["?", "This list"]];
const showKeys = () => openDlg("Keyboard", "Subtext", `<div class="keys">${KEYS.map(([k, w]) => `<div class="row" style="align-items:center"><kbd>${k}</kbd><div class="body">${w}</div></div>`).join("")}</div>`, null);
function aiSettings() {
  const a = ai(), sel = `<select class="ds-select" id="s-prov">${Object.entries(PROVIDER).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`;
  return `${a ? `<div class="row" style="align-items:center"><span class="mi" style="color:var(--status-success-text)">check_circle</span><div class="body">Connected to ${PROVIDER[a.provider]}. <span class="muted">Model: ${esc(a.model || AI_MODEL[a.provider])}${store.get("ailast") ? `, last used ${esc(store.get("ailast"))}` : ""}.</span></div><button type="button" class="ds-button is-small is-minimal" id="s-ai-off">Disconnect</button></div>`
    : `<div class="actions"><button type="button" class="ds-button is-small is-primary" id="s-or"><span class="mi">login</span> Sign in with OpenRouter</button></div>
    <div class="two"><div class="ds-field"><label class="ds-field-label" for="s-prov">Or use a key from</label>${sel}</div>${field("s-key", "API key", "")}</div>`}
    ${a ? `<label class="ds-check"><input type="checkbox" id="s-autocoach" ${S.autoCoach ? "checked" : ""}> Coach every graded answer in Drill <span class="muted">(sends each answer)</span></label>` : ""}
    <p class="muted small" style="margin:0">It drafts stories from a resume, a job's answers from its posting, and coaching notes. Nothing is sent until you press a button that says so. Keys stay in this browser, so cap your key's spend on the provider's site. AI never runs in Live.</p>`;
}
// Where the pack came from, in a line: the sample, a file, or the Sheet (whose next Load replaces edits made here).
function sourceLine() {
  if (!localStorage.getItem("rh.pack")) return "You're on the sample, a made-up person. Open your own, or set it up.";
  const s = store.get("source") || {}, edited = s.edited ? " Edited here since." : "";
  return s.kind === "sheet" ? `From your Google Sheet.${s.edited ? " Edited here since, and the next Load replaces those edits." : ""}` : s.kind === "file" ? `From ${s.name}.${edited}` : s.kind === "new" ? "Set up here." + edited : "Kept in this browser.";
}
// One file holds everything: the pack (so the Sheet tool and Open both read it) plus progress and settings. Never the AI key.
function saveFile() {
  const progress = {}; for (const k of Object.keys(localStorage)) if (k.startsWith("rh.") && !["rh.ai", "rh.pack", "rh.source", "rh.loaded"].includes(k)) progress[k] = localStorage.getItem(k);
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({}, PACK, { saved: new Date().toISOString(), progress }), null, 1)], { type: "application/json" })); a.download = "subtext.json"; a.click();
}
// Every load goes through here: keep the pack, say where it came from, and say what came in after the reload.
function usePack(pack, source, progress) {
  if (progress) for (const [k, v] of Object.entries(progress)) if (k.startsWith("rh.") && k !== "rh.ai") localStorage.setItem(k, v);
  localStorage.setItem("rh.pack", JSON.stringify(pack)); store.set("source", source); store.set("seen", 1);
  if (!progress || !progress["rh.posting"]) store.set("posting", null);
  store.set("loaded", source.kind === "new" ? `Ready: ${Core.packCounts(pack)}.` : `Loaded ${Core.packCounts(pack)} from ${source.kind === "sheet" ? "your Sheet" : source.name}.`);
  location.reload();
}
// A file from Save (pack plus progress), a bare pack, or an older progress export ({subtext: 1, data}). Returns an error sentence, or reloads.
async function openFile(f) {
  let j; try { j = JSON.parse(await f.text()); } catch (e) { return "That file isn't a Subtext file."; }
  if (j.subtextPack) { const r = Core.merge(j); if (r.error) return "That pack breaks a rule. " + r.error; const { progress, saved, ...pack } = j; return usePack(pack, { kind: "file", name: f.name }, progress); }
  if (j.subtext && j.data) { const pack = j.data["rh.pack"] && JSON.parse(j.data["rh.pack"]); if (pack && Core.merge(pack).error) return "The pack in that file breaks a rule. " + Core.merge(pack).error;
    if (pack) return usePack(pack, { kind: "file", name: f.name }, j.data); for (const [k, v] of Object.entries(j.data)) if (k.startsWith("rh.") && k !== "rh.ai") localStorage.setItem(k, v); return location.reload(); }
  return "That file isn't a Subtext file.";
}
async function openSheet(url) { store.set("sheet", url || null); const r = Core.sheetToPack(await readSheet(url)); if (r.error) throw new Error("The Sheet breaks a rule. " + r.error); usePack(r.pack, { kind: "sheet", url }); }
// The Open controls, shared by Settings and first-run setup: a file, or a Google Sheet address.
const openControls = () => `<div class="actions"><label class="ds-button is-small is-primary" for="s-import" tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}"><span class="mi">folder_open</span> Open a file</label><input type="file" id="s-import" accept="application/json,.json" hidden></div>
  <div class="ds-field"><label class="ds-field-label" for="s-sheet">Or a Google Sheet <span class="muted" style="font-weight:400">signs in with Google, read only</span></label><div class="actions" style="flex-wrap:nowrap"><input class="ds-input" id="s-sheet" placeholder="https://docs.google.com/spreadsheets/d/..." value="${esc(store.get("sheet") || "").replace(/"/g, "&quot;")}"><button type="button" class="ds-button is-small" id="s-sheet-load"><img src="brand/google-sheets.png" alt="" width="16" height="16"> Load</button></div></div>`;
function wireOpen(fail) {
  $("#s-import").onchange = async e => { const f = e.target.files[0]; if (f) { const err = await openFile(f); if (err) fail(err); } };
  const warm = () => { if (GOOGLE_CLIENT_ID) loadGsi().catch(() => {}); };
  if (store.get("sheet")) warm(); $("#s-sheet").onfocus = warm; $("#s-sheet-load").onpointerenter = warm;
  $("#s-sheet-load").onclick = async () => { const b = $("#s-sheet-load"); b.disabled = true; try { await openSheet($("#s-sheet").value.trim()); } catch (x) { b.disabled = false; fail(x.message); } };
}
let advOpen = false;
function showSettings(msg, tone = "success") {
  const voices = window.speechSynthesis ? speechSynthesis.getVoices().filter(v => /^en/.test(v.lang)) : [];
  const opt = (v, cur) => `<option value="${esc(v.name)}" ${v.name === cur ? "selected" : ""}>${esc(v.name.replace(/^Microsoft /, ""))}${/Natural|Online/.test(v.name) ? " (neural)" : ""}</option>`;
  const num = (id, label, v, hint) => `<div class="ds-field"><label class="ds-field-label" for="${id}">${label} <span class="muted" style="font-weight:400">${hint}</span></label><input class="ds-input" id="${id}" type="number" value="${v}"></div>`;
  const out = store.get("output"), mine = !!localStorage.getItem("rh.pack");
  openDlg("Settings", "Kept in this browser.", `<div class="form">
    ${sec("Your stuff", "your stories and jobs, plus your progress")}<p class="muted small" style="margin:0">${esc(sourceLine())}</p>${openControls()}
    <div class="actions"><button type="button" class="ds-button is-small" id="s-export"><span class="mi">download</span> Save to file</button>${mine ? "" : `<button type="button" class="ds-button is-small" id="s-setup"><span class="mi">person_add</span> Set up my own</button>`}${mine ? `<span class="spacer"></span><button type="button" class="ds-button is-small is-minimal" id="s-sample" style="color:var(--status-critical-text)">Back to the sample</button>` : ""}</div>
    <p class="muted small" style="margin:0">Save to file keeps everything in one file to open later, on any computer. Your AI key is never in it.</p>
    ${sec("Interviewer voice")}<div class="two"><div class="ds-field"><label class="ds-field-label" for="s-voice">Voice</label><select class="ds-select" id="s-voice"><option value="">Best available</option>${voices.map(v => opt(v, S.voice)).join("")}</select></div>${num("s-rate", "Speed", S.rate, "1 is normal")}</div>
    ${sec("On calls", "how you hear the interviewer")}<div class="ds-field"><label class="ds-field-label" for="s-output">I use</label><select class="ds-select" id="s-output">${[["", `Auto (${autoOut.label ? `${autoOut.mode}, from ${autoOut.label}` : "speakers until the mic is on"})`], ["speakers", "Speakers"], ["headphones", "Headphones"]].map(([v, l]) => `<option value="${v}" ${(out === "speakers" || out === "headphones" ? out : "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>
    ${sec("AI help", "optional, your own account")}${aiSettings()}
    <details class="adv"${advOpen ? " open" : ""}><summary>Advanced</summary><div class="form">
      ${sec("Time")}<div class="two">${num("s-bit", "Answer limit", S.bitMax, "seconds")}${num("s-story", "Story limit", S.storyMax, "seconds")}</div><div class="two">${num("s-warn", "Live amber at", S.warnAt, "seconds")}${num("s-over", "Live red at", S.overAt, "seconds")}</div>
      ${sec("Grading")}<label class="ds-check"><input type="checkbox" id="s-strict" ${S.strict ? "checked" : ""}> Key phrases need the exact words <span class="muted">(off: most of them)</span></label>
      ${sec("AI model")}${field("s-model", "Model", ai() && ai().model || "", "input", `optional, blank uses ${ai() ? AI_MODEL[ai().provider] : "each provider's default"}${ai() && ai().provider === "openrouter" ? ". A full setup costs about 15 cents on it and a coached answer about a cent. For cheaper and thinner, type openrouter/auto" : ""}`)}
      ${sec("Look")}<div class="ds-segmented">${[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => `<button type="button" data-theme="${v}" aria-pressed="${(store.get("theme") || "auto") === v}">${l}</button>`).join("")}</div>
      <div class="actions"><button type="button" class="ds-button is-small" id="s-keys">Keyboard</button><button type="button" class="ds-button is-small" id="s-reset" title="Settings back to the defaults. Your pack and progress stay.">Default settings</button><button type="button" class="ds-button is-small" id="s-progress" title="Pass counts back to zero for every job. Your pack and settings stay.">Reset progress</button><span class="spacer"></span><button type="button" class="ds-button is-small is-minimal" id="s-wipe" style="color:var(--status-critical-text)">Factory reset</button></div></div></details>
    </div>`, null, `<span class="spacer"></span><button type="button" class="ds-button is-small" id="bit-cancel">Cancel</button><button type="button" class="ds-button is-small is-primary" id="s-save"><span class="mi">check</span> Save</button>`, true);
  if (msg) toast(msg, tone);
  dlg.querySelector("details.adv").ontoggle = e => { advOpen = e.target.open; };
  $("#s-export").onclick = saveFile;
  wireOpen(m => toast(m, "critical"));
  if ($("#s-setup")) $("#s-setup").onclick = () => onboarding();
  if ($("#s-sample")) $("#s-sample").onclick = async () => { if (!await ask("Go back to the sample pack?", "Your own answers, stories and jobs are deleted from this browser. Save to file first to keep them.", "Delete my pack", true)) return; for (const k of ["rh.pack", "rh.source"]) localStorage.removeItem(k); store.set("posting", null); location.reload(); };
  $("#s-progress").onclick = async () => { if (!await ask("Reset progress?", "Pass counts go back to zero for every job. Your pack and settings stay.", "Reset progress", true)) return; resetProgress(); header(); render(); showSettings("Progress reset"); };
  // Factory reset: everything this site keeps in this browser, so it opens as it did the first time. Your Google Sheet and files elsewhere aren't touched.
  $("#s-wipe").onclick = async () => { if (!await ask("Factory reset?", "Your pack, progress, settings, AI connection, saved Sheet address, job posting files and the downloaded speech model are deleted from this browser. Subtext opens as it did the first time. Save to file first to keep your pack. Your Google Sheet isn't touched.", "Factory reset", true)) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith("rh.")) localStorage.removeItem(k); sessionStorage.clear();
    try { indexedDB.deleteDatabase("subtext"); } catch (e) {}
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    location.reload(); };
  if ($("#s-key")) $("#s-key").type = "password";
  if ($("#s-or")) $("#s-or").onclick = () => openRouterSignIn();
  if ($("#s-ai-off")) $("#s-ai-off").onclick = () => { localStorage.removeItem("rh.ai"); showSettings("Disconnected"); };
  $("#s-save").onclick = () => {
    const key = $("#s-key") && $("#s-key").value.trim(), model = $("#s-model").value.trim(), cur = store.get("ai");
    if (key) store.set("ai", { provider: $("#s-prov").value, key, model }); else if (cur) store.set("ai", Object.assign(cur, { model })); Object.assign(S, { voice: $("#s-voice").value, rate: +$("#s-rate").value || 1, bitMax: +$("#s-bit").value || 45, storyMax: +$("#s-story").value || 75, warnAt: +$("#s-warn").value || 40, overAt: +$("#s-over").value || 60, strict: $("#s-strict").checked, autoCoach: !!($("#s-autocoach") && $("#s-autocoach").checked) }); store.set("output", $("#s-output").value || null); store.set("settings", S); closeBit(); paintHear(); toast("Settings saved"); };
  $("#s-reset").onclick = () => { Object.assign(S, DEFAULTS); store.set("settings", S); showSettings("Back to the defaults"); };
  $("#s-keys").onclick = showKeys;
  dlg.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => { store.set("theme", b.dataset.theme); applyTheme(); showSettings(); });
}

// ---------- Google Sheet: the only code that talks to Google, and only when Load is clicked. Read only; the token lives in memory. ----------
const GOOGLE_CLIENT_ID = "495327765299-pcoukne6nkhcn6co8hnk98fik3nofjga.apps.googleusercontent.com";  // OAuth web client ID for this site's address; see the README, Load from a Google Sheet
let gToken = null, gsi = null;
// The sign-in window must open inside the click, so the script loads before it: when the Sheet field is used or a Sheet is saved.
const loadGsi = () => gsi || (gsi = new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.onload = ok; sc.onerror = () => { gsi = null; no(new Error("Couldn't reach Google sign-in. Check the connection.")); }; document.head.appendChild(sc); }));
async function googleToken() {
  if (!GOOGLE_CLIENT_ID) throw new Error("This copy of Subtext has no Google client ID yet. See the README, Load from a Google Sheet.");
  if (gToken && gToken.exp > Date.now()) return gToken.t;
  if (!(window.google && google.accounts && google.accounts.oauth2)) await loadGsi();
  return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    callback: r => { if (r.error) return no(new Error("Google sign-in didn't finish.")); gToken = { t: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 }; ok(gToken.t); },
    error_callback: e => no(new Error(e.type === "popup_failed_to_open" ? "The browser blocked the Google sign-in window. Allow pop-ups for this site (the icon at the right of the address bar), then click Load again." : "Google sign-in was closed.")) }).requestAccessToken());
}
async function readSheet(url) {
  const id = (String(url).match(/\/spreadsheets\/d\/([\w-]+)/) || [])[1];
  if (!id) throw new Error("Paste the Sheet's address, the one that starts https://docs.google.com/spreadsheets/d/");
  const tabs = Object.keys(Core.SHEET), tok = await googleToken();
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${tabs.map(t => "ranges=" + encodeURIComponent(t)).join("&")}`, { headers: { Authorization: "Bearer " + tok } });
  if (r.status === 401) gToken = null;
  if (!r.ok) throw new Error({ 400: `The Sheet needs these tabs: ${tabs.join(", ")}.`, 401: "Google sign-in expired. Click Load again.", 403: "That Google account can't open this Sheet.", 404: "That Sheet wasn't found." }[r.status] || `Google couldn't read the Sheet (${r.status}).`);
  const j = await r.json();
  return Object.fromEntries(tabs.map((t, i) => [t, j.valueRanges[i].values || []]));
}

// ---------- shell ----------
const shell = $("#shell"), side = $("#side");
// Screen readers hear state changes (listening, forty seconds, over, stop) once each, from a live region; the timer itself stays quiet.
let announced = "";
const announce = t => { if (t === announced) return; announced = t; const a = $("#announce"); if (a) a.textContent = t; };
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
document.addEventListener("visibilitychange", () => { if (!document.hidden && live.on && !live.rec && live.arm) live.arm(); });
function render() {
  live.painted = ""; live.reported = null;
  if (tab !== "Live" && live.on) live.stop();
  if (tab !== "Live" && hearCall.on) hearCall.stop();
  if (tab !== "Drill") drill.stop();
  const v = $("#view"); v.innerHTML = { Drill: drillView, Map: mapView, Live: liveView, Stories: storiesView, Job: jobView }[tab](); if (tab === "Live") paintHear(); v.classList.remove("enter"); void v.offsetWidth; v.classList.add("enter");
  const navBtn = t => `<button type="button" class="ds-nav-item" ${t.id === tab ? 'aria-current="page"' : ""} data-tab="${t.id}" title="${t.id}"><span class="mi${t.id === tab ? " fill" : ""}">${t.icon}</span><span class="ds-nav-label">${t.id}</span></button>`;
  $("#nav").innerHTML = ["Interview", "Practice", "Prepare"].map(g => `<div class="ds-nav-section"><div class="ds-nav-section-label">${g}</div>${TABS.filter(t => t.group === g).map(navBtn).join("")}</div>`).join("");
  shell.classList.remove("is-drawer-open"); $("#main").scrollTop = 0; header();
}
$("#nav").onclick = e => { const b = e.target.closest("button"); if (!b) return; tab = b.dataset.tab; render(); };
$("#view").onclick = e => {
  const sd = e.target.closest("[data-sdrill]"); if (sd) { const sid = sd.dataset.sdrill; tab = "Drill"; drill.next(drillable.find(b => b.proof.includes(sid)).id); drill.deeper(sid); render(); return; }
  const ed = e.target.closest("[data-edit]"); if (ed) { if (ed.dataset.edit === "posting") editPosting(); else editStory(ed.dataset.id); return; }
  const jb = e.target.closest("[data-switch],[data-reset],[data-remove],[data-round],#who-add,#r-open"); if (jb) { jobClick(jb); return; }
  const item = e.target.closest("[data-bit],[data-rap],[data-pick]");
  if (item) { if (item.dataset.bit) showBit(item.dataset.bit); else if (item.dataset.rap) showRapport(+item.dataset.rap); else { drill.next(item.dataset.pick); drill.paint(); } return; }
  const id = e.target.closest("button") && e.target.closest("button").id;
  if (id === "d-start") drill.start(); else if (id === "d-stop") drill.stop(); else if (id === "d-skipask") drill.skipAsk(); else if (id === "d-peek") peek();
  else if (id === "d-skip" || id === "d-next") { drill.next(); drill.paint(); } else if (id === "d-again") { drill.phase = "ask"; drill.result = null; drill.coach = null; drill.paint(); }
  else if (id === "d-coach") drill.coachMe(); else if (id === "d-follow") drill.followUp(); else if (id === "d-mockread") drill.mockRead();
  else if (id === "d-mock") drill.startMock(5); else if (id === "d-endmock") drill.endMock(); else if (id === "d-deeper") { drill.deeper(); drill.paint(); }
  else if (e.target.closest("[data-level]")) { store.set("level", e.target.closest("[data-level]").dataset.level); render(); }
  else if (id === "l-float") floatLive();
  else if (id === "l-drill") { tab = "Drill"; drill.next(); render(); }
  else if (id === "l-notes") { navigator.clipboard.writeText(notesText()).then(() => toast("Notes copied"), () => toast("Couldn't copy", "critical")); }
  else if (id === "m-newbit") editBit(null, true); else if (id === "m-req") { tab = "Job"; render(); } else if (id === "m-new") newInterview(); else if (id === "st-new") editStory();
  else if (id === "l-toggle") { if (live.on) live.stop(); else live.start(); }
  else if (id === "l-new") live.newQuestion(); else if (id === "l-hear" || e.target.closest("[data-hear]")) { hearCall.on ? hearCall.stop() : hearCall.start(); }
  else if (e.target.closest("[data-alt]")) live.swap(e.target.closest("[data-alt]"));
  else if (e.target.closest("[data-card]")) live.go(+e.target.closest("[data-card]").dataset.card);
};
document.addEventListener("keydown", e => {
  if (document.querySelector("dialog[open]") || ["TEXTAREA", "INPUT", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
  if (tab === "Drill") {
    if (e.key === " ") { e.preventDefault(); if (drill.phase === "listening") drill.stop(); else if (drill.phase === "asking") drill.skipAsk(); else if (drill.phase === "ask") drill.start(); else if (drill.phase === "graded" && !drill.mock) { drill.phase = "ask"; drill.result = null; drill.paint(); } }
    if (e.key === "Enter" && !drill.mock) { drill.next(); drill.paint(); }
    if (e.key === "Escape" && drill.mock) drill.endMock();
    if ((e.key === "p" || e.key === "P") && !drill.mock && (drill.phase === "ask" || drill.phase === "graded")) peek();
  }
  if (tab === "Live" && (e.key === "n" || e.key === "N")) live.newQuestion();
  if (tab === "Live" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) live.go(live.at + (e.key === "ArrowLeft" ? -1 : 1));
  if (tab === "Live" && (e.key === "m" || e.key === "M")) { const d = document.querySelector("#now .feeditem:not([hidden]) details.more"); if (d) { d.open = !d.open; pipShow(d.closest(".feeditem")); } }
  if (/^[1-5]$/.test(e.key)) { tab = TABS[+e.key - 1].id; render(); }
  if (e.key === "?") showKeys();
});
$("#info").onclick = showHow;
// Pass counts for one job (answers and stories), or for every job with no id.
const resetProgress = id => { for (const k of Object.keys(localStorage)) if (id ? k.startsWith("rh." + id + ".clean.") || k.startsWith("rh." + id + ".story.") : /^rh\.[^.]+\.(clean|story)\./.test(k)) localStorage.removeItem(k); };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24);
// ---------- Job: the one you're preparing for (its posting, pay number, why-us, questions), and the others you've added. All in this browser. ----------
function jobView() {
  const p = PACK.postings[POST.id] || POST, r = POST.req || {}, kill = POST.kill && bitById[POST.kill], why = (p.why_us || {}).opener;
  const posting = r.url || r.file || r.text
    ? `${safeUrl(r.url) ? lbl("Link", `<a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a>`) : ""}${r.file ? lbl("File", `<button type="button" class="ds-button is-small" id="r-open"><span class="mi">open_in_new</span> ${esc(r.file.name)}</button>`) : ""}${r.text ? `<details class="say"><summary>The posting text</summary><div class="reqtext">${esc(r.text)}</div></details>` : ""}`
    : `<button type="button" class="drop" data-edit="posting"><span class="mi">upload_file</span><span><b>Add the job posting</b> Paste a link, upload the file, or paste the text.</span></button>`;
  const none = text => `<span class="muted">${text}</span>`;
  // What the posting names, against the stories. No AI: it's a word match, so read it as a list of leads.
  const f = r.text ? Core.fit(r.text, STORY, POST.company + " " + POST.name) : { have: [], gap: [] };
  const names = f.have.length || f.gap.length ? lbl("What it names", `${f.have.map(h => `<div><b>${esc(h.name)}</b> <span class="muted">${h.ids.slice(0, 2).map(id => esc(STORY[id].title)).join(", ")}</span></div>`).join("")}${f.gap.length ? `<div class="muted" style="margin-top:6px">No story mentions: ${f.gap.map(esc).join(", ")}</div>` : ""}`) : "";
  const rows = DATA.postings.map(q => { const d = q.bits.filter(b => b.drill !== false), n = d.filter(b => (store.get(q.id + ".clean." + b.id) || 0) >= 3).length, cur = q.id === POST.id;
    return `<div class="irow${cur ? " cur" : ""}"><div class="ib"><div class="it"><b>${esc(q.company || q.name)}</b>${cur ? `<span class="ds-pill is-info">preparing</span>` : ""}</div><div class="muted small">${esc(q.role)}</div>
      <div class="ds-progress" style="margin-top:8px"><div class="ds-progress-label"><span>Answers ready</span><strong>${n} of ${d.length}</strong></div><div class="ds-progress-track"><div class="ds-progress-fill" style="width:${d.length ? 100 * n / d.length : 0}%"></div></div></div></div>
      <div class="ia">${cur ? "" : `<button type="button" class="ds-button is-small" data-switch="${q.id}"><span class="mi">swap_horiz</span> Prepare for this</button>`}<button type="button" class="ds-button is-icon is-small" data-reset="${q.id}" title="Reset progress" aria-label="Reset progress for ${esc(q.company || q.name)}"><span class="mi">restart_alt</span></button>${DATA.postings.length === 1 ? "" : `<button type="button" class="ds-button is-icon is-small" data-remove="${q.id}" title="Remove" aria-label="Remove ${esc(q.company || q.name)}"><span class="mi">delete</span></button>`}</div></div>`; }).join("");
  return `<div class="page">${pageHead("Job", `<button type="button" class="ds-button is-small" data-edit="posting"><span class="mi">edit</span> Edit</button><button type="button" class="ds-button is-small is-primary" id="m-new"><span class="mi">add</span> New job</button>`)}
    <div class="stack"><section class="ds-card jobcard"><header><div><h2 class="display">${esc(POST.company || POST.name)}</h2><p class="muted">${esc(POST.role)}</p></div></header>
      ${POST.about ? `<p>${esc(POST.about)}</p>` : ""}${p.notes && p.notes.length ? lbl("Fit", p.notes.map(esc).join("<br>")) : ""}
      ${sec("The job posting")}${posting}${names}</section>
    <section class="ds-card jobcard"><h3>This call</h3>
      <div class="ds-segmented" role="group" aria-label="Round">${Object.entries(ROUNDS).map(([k, v]) => `<button type="button" data-round="${k}" aria-pressed="${POST.round === k}">${v[0]}</button>`).join("")}</div>
      ${ROUNDS[POST.round] ? `<p style="margin:12px 0 0">${ROUNDS[POST.round][1]}</p><p class="muted small" style="margin:4px 0 0">Drill first: ${ROUNDS[POST.round][2].map(id => (CL.find(c => c.id === id) || {}).name).filter(Boolean).join(", ")}</p>` : `<p class="muted small" style="margin:12px 0 0">Pick the round. Each one checks for something different.</p>`}
      ${lbl("Who's on the call", `${peopleHtml() || none("Nobody yet.")}<div style="margin-top:8px"><button type="button" class="ds-button is-small" id="who-add"><span class="mi">person_add</span> Add from a LinkedIn PDF</button></div><p class="muted small" style="margin:6px 0 0">On their LinkedIn profile: the More button, then Save to PDF. It's read in this browser${ai() ? ", then sent to your AI for talking points" : ""}.</p>`)}
      ${lbl("Pay number", p.target && !/^\$0+K$/.test(p.target) ? `<b>${esc(p.target)}</b>${p.fallback ? `<div class="muted">${esc(p.fallback)}</div>` : ""}` : none("Not set. One number, then silence."))}
      ${lbl("Why this job", why && !/^\*One reason\*/.test(why) ? mark(why) : none("Not set. One concrete reason, with a number."))}
      ${lbl("Kill question", kill ? `${esc(kill.asks[0])} <span class="muted">(${esc(kill.title)})</span>` : none("Not set. The question they'll press hardest on."))}
      ${lbl("Your questions", `<ol class="qs">${POST.questions.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`)}</section>
    <section class="ds-card"><h3>Your jobs</h3><p class="muted small">Each job keeps its own answers and progress. The one you're preparing for drives Drill, Live and the Map.</p><div class="ilist">${rows}</div></section></div></div>`;
}
async function jobClick(b) {
  if (b.id === "r-open") { const f = await fileGet("req." + POST.id).catch(() => null); if (!f) return toast("The file isn't in this browser anymore. Add it again in Edit.", "critical"); const u = URL.createObjectURL(f); window.open(u, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  else if (b.dataset.round) commit(p => { const P = p.postings[POST.id]; P.round = P.round === b.dataset.round ? "" : b.dataset.round; }, b, "Round set");
  else if (b.id === "who-add") { const i = Object.assign(document.createElement("input"), { type: "file", accept: ".pdf,.docx,.txt" }); i.onchange = () => i.files[0] && addWho(i.files[0], b); i.click(); }
  else if (b.dataset.switch) { store.set("posting", b.dataset.switch); location.reload(); }
  else if (b.dataset.reset) { if (!await ask("Reset progress?", "The pass counts for this job go back to zero.", "Reset")) return; resetProgress(b.dataset.reset); header(); render(); toast("Progress reset"); }
  else if (b.dataset.remove) { const id = b.dataset.remove; if (!await ask(`Remove ${PACK.postings[id].name}?`, "This can't be undone. Use Save to file in Settings first to keep a copy.", "Remove", true)) return;
    if (commit(p => { delete p.postings[id]; }, b, "Removed")) { fileDel("req." + id).catch(() => {}); resetProgress(id); if (POST.id === id) store.set("posting", null); } }
}
const blankPosting = (company, role) => ({ id: slug(company), name: `${company}, ${role}`, company, role, about: "", notes: [], target: "$000K", fallback: "If ... is the budget, I'd want to see ...",
  why_us: { opener: "*One reason*: [fill this in with a number you can prove].", body: "[Two sentences on the role and the moment.]" }, kill: "",
  questions: ["[What does the hiring manager want different a year from now?]", "[A question that shows you read the job description.]", "[A third real question.]"], rapport: [], overrides: {}, extra: [] });
function newInterview() {
  const mine = Object.values(PACK.stories || {}).map(s => `${s.title}: ${s.Result || s.say || ""}`).join("\n");
  openDlg("New job", "Starts with the base answers. Fill in why-us and the kill question after, or let AI draft them from the posting.", `<div class="form">
    ${sec("The job")}<div class="two">${field("m-company", "Company", "")}${field("m-role", "Role title", "")}</div>${reqFields()}
    ${sec("Draft the answers with AI", "optional")}${ai() ? `<label class="ds-check"><input type="checkbox" id="b-on"> Draft this job's answers from the posting text, my resume and my stories, for me to edit</label>` : `<p class="muted small">Connect AI in Settings to have it draft why-us, the questions and any extra answers from the job posting.</p>`}
    <div id="b-form" hidden class="stack" style="gap:12px;margin-top:8px"><p class="muted small" style="margin:0">Read every answer before you trust it.</p>
      ${field("b-resume", "Your resume", "", "textarea", "paste the text")}${field("b-stories", "Your stories", mine, "textarea", "from Stories; edit what gets sent")}</div></div>`, null, footSave("m-create", "Create"), true);
  wireReq();
  const sync = () => { const on = $("#b-on").checked; $("#b-form").hidden = !on; $("#m-create").innerHTML = `<span class="mi">${on ? "auto_awesome" : "check"}</span> ${on ? "Draft" : "Create"}`; };
  if ($("#b-on")) $("#b-on").onchange = sync;
  $("#m-create").onclick = async e => {
    const btn = e.currentTarget, company = $("#m-company").value.trim(), role = $("#m-role").value.trim() || "Role", pid = slug(company), draft = !!$("#b-on") && $("#b-on").checked;
    if (!pid) return edMsg("Company name needed.");
    if (PACK.postings[pid]) return edMsg(`${company} is already in your jobs.`);
    if (draft && !$("#r-text").value.trim()) return edMsg("Paste the job description text to draft from it.");
    btn.disabled = true; const req = await readReq(pid); btn.disabled = false;
    if (typeof req === "string") return edMsg(req);
    let P = Object.assign(blankPosting(company, role), { req }), note = "Added";
    if (draft) {
      const prompt = draftPrompt(req.text, $("#b-resume").value, $("#b-stories").value); if (!await aiOK("draft", prompt)) return;
      btn.disabled = true; edMsg("Drafting, this takes a minute", "muted");
      try { P = Object.assign(fromDraft(await aiJSON(prompt), company, role), { req }); note = "Drafted"; }
      catch (x) { btn.disabled = false; return edMsg(x.message); }
    }
    commit(p => {
      p.postings[pid] = P; const err = Core.merge(p).error;
      if (err && draft) { P.extra = []; P.overrides = {}; if (Core.merge(p).error) P.why_us = blankPosting(company, role).why_us; note = "Drafted, without the new answers: " + err; }  // keep why-us and the questions; the drafted bits broke a rule
    }, btn, note) ? store.set("posting", pid) : (btn.disabled = false);
  };
}
// Build my bits: a model drafts the posting from the job description, the resume and the stories. Called from this browser with the key the user brings.
function draftPrompt(jd, resume, stories) {
  const base = PACK.content.bits.filter(b => b.drill !== false).map(b => ({ id: b.id, title: b.title, real: b.real, asks: b.asks }));
  const schema = { company: "", role: "", about: "two lines on the company and the role", fit: [{ requirement: "", rating: "Strong|Partial|Gap", why: "" }],
    kill: "the id of the base bit this interviewer will press hardest on, or the id of a new extra bit",
    why_us: { opener: "one sentence of 15 words or fewer, one concrete reason with a number or fact from the resume; *phrases* marked with asterisks become anchors", body: "two sentences on the role and the moment" },
    questions: ["three questions the candidate asks them"], overrides: { "<base bit id>": { asks: ["questions in this posting's own wording"], truth: "optional one true line for a soft spot" } },
    extra: [{ id: "lowercase_id", cluster: "team|craft|why|soft", title: "", asks: [""], real: "the real question under it", opener: "ONE sentence of 15 words or fewer that contains a number", body: "two or three sentences, *phrases* marked with asterisks", keys: ["routing words"], proof: [] }] };
  return `You are helping a job candidate prepare answers in their own voice. Return ONLY a JSON object with this shape (no prose, no markdown):
${JSON.stringify(schema, null, 1)}

Rules: every opener contains a number or a concrete fact from the resume and runs 15 words or fewer, because it's read at a glance on a live call, so the detail goes in the body; never invent facts, numbers or names; plain words, contractions, no em dashes, no semicolons; each answer is 30 to 45 seconds spoken; overrides only for base bits whose question this posting words differently or will press on; extra bits only where the base bits have no answer (two at most); questions are specific to this company.
The base bits that already exist (do not recreate them): ${JSON.stringify(base)}

JOB DESCRIPTION:
${jd.slice(0, 12000)}

RESUME:
${resume.slice(0, 12000)}

STORIES (the candidate's own, with numbers):
${stories.slice(0, 12000)}
`;
}
const DRAFT_FIELDS = ["title", "asks", "real", "opener", "body", "truth", "keys", "proof", "max", "cluster"];
function fromDraft(d, company, role, stories = PACK.stories) {
  const t = Object.assign(blankPosting(company, d.role || role), { about: d.about || "", notes: (d.fit || []).map(f => `${f.rating || ""}: ${f.requirement || ""}. ${f.why || ""}`.trim()),
    why_us: d.why_us && d.why_us.opener ? d.why_us : blankPosting(company, role).why_us, kill: d.kill || "",
    extra: (d.extra || []).map(x => Object.assign({ keys: [], body: "" }, x, { proof: (x.proof || []).filter(s => typeof s === "string" && stories[s]) })) });
  const qs = (d.questions || []).slice(0, 3); if (qs.length) t.questions = qs.concat(t.questions).slice(0, 3);
  const ids = new Set([...PACK.content.bits.map(b => b.id), ...t.extra.map(x => x.id)]);
  t.overrides = Object.fromEntries(Object.entries(d.overrides || {}).filter(([k]) => ids.has(k)).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([f]) => DRAFT_FIELDS.includes(f)))]));
  if (!ids.has(t.kill)) t.kill = "";
  return t;
}
$("#voice").onclick = () => { store.set("mute", !store.get("mute")); header(); };
$("#settings").onclick = () => showSettings();
$("#posting").innerHTML = DATA.postings.map(p => `<option value="${p.id}" ${p.id === POST.id ? "selected" : ""} title="${esc(p.name)}">${esc(p.company || p.name)}</option>`).join("");
$("#posting").onchange = e => { store.set("posting", e.target.value); location.reload(); };
if (window.speechSynthesis) speechSynthesis.getVoices();
$("#rail-collapse").onclick = () => { side.classList.add("is-collapsed"); store.set("rail", 1); };
$("#rail-expand").onclick = () => { side.classList.remove("is-collapsed"); store.set("rail", 0); };
$("#nav-open").onclick = () => shell.classList.add("is-drawer-open");
$("#scrim").onclick = () => shell.classList.remove("is-drawer-open");
const narrow = matchMedia("(max-width: 760px)"); const fit = () => shell.classList.toggle("is-narrow", narrow.matches); narrow.addEventListener("change", fit); fit();
if (store.get("rail")) side.classList.add("is-collapsed");
const darkMQ = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => { const t = store.get("theme") || "auto"; document.documentElement.dataset.theme = t === "auto" ? (darkMQ.matches ? "dark" : "light") : t; };
darkMQ.addEventListener("change", applyTheme); applyTheme();
render();
openRouterReturn();
// ---------- First-run setup: stories first (open them, draft them from a resume, or write them), then the job, then Drill. ----------
// Nothing is kept until Finish, which builds a pack from the sample's base answers (Core.freshPack) and checks it like any save.
const ob = { stories: {}, queue: [], i: 0, resume: "" };
const obFoot = (left, right) => `${left}<span class="muted" id="ed-msg"></span><span class="spacer"></span>${right}`;
const obBtn = (id, label, primary) => `<button type="button" class="ds-button is-small${primary ? " is-primary" : ""}" id="${id}">${label}</button>`;
function onboarding() {
  ob.stories = {}; ob.queue = []; ob.i = 0; ob.resume = "";
  const opt = (id, icon, title, text) => `<button type="button" class="ob-opt" id="${id}"><span class="mi">${icon}</span><span><b>${title}</b><span class="muted">${text}</span></span></button>`;
  openDlg("Set up Subtext", "Step 1 of 2: your job stories. Every answer you practice is backed by one.", `<div class="ob">${opt("ob-have", "folder_open", "I have stories", "Open a Subtext file or your Google Sheet.")}${opt("ob-resume", "description", "I have a resume", "AI drafts stories from it. You keep, fix or skip each one.")}${opt("ob-new", "edit_note", "Start from scratch", "Write them one at a time. No AI needed.")}</div>`, null,
    obFoot(`<button type="button" class="ds-button is-small is-minimal" id="ob-sample">Try the sample first</button>`, ""), true);
  $("#ob-sample").onclick = () => { store.set("seen", 1); closeBit(); };
  $("#ob-have").onclick = obHave; $("#ob-resume").onclick = obResume; $("#ob-new").onclick = () => { ob.queue = []; obStory(); };
}
function obHave() {
  openDlg("Open your stories", "Step 1 of 2. A file from Save to file, a pack file, or your Google Sheet. It has your jobs too, so this is the only step.", `<div class="form">${openControls()}</div>`, null, obFoot(obBtn("ob-back", "Back"), ""), true);
  wireOpen(m => edMsg(m)); $("#ob-back").onclick = onboarding;
}
const storiesPrompt = resume => `Turn this resume into job stories for interview practice: one story per real accomplishment that has a result, up to 10. Use only facts and numbers in the resume. Never invent any.
Return ONLY JSON: {"stories": [{"title": "a few words", "Situation": "what was going on", "Action": "what the candidate did, first person", "Result": "what changed, with the numbers", "Lesson": "one line", "say": "the story as the candidate would say it in under a minute, first person, opening with the result and its number, two or three key phrases in *asterisks*"}]}
Every number in "say" must also appear in Situation, Action or Result. ${STYLE}
RESUME AND OTHER CAREER DOCUMENTS:
${resume}`;
function obResume() {
  const a = ai();
  openDlg("Draft stories from your resume", "Step 1 of 2. Add your resume. AI drafts the stories, then you go through them one at a time.", `<div class="form">
    ${a ? "" : `<div class="ds-card banner"><div class="row" style="align-items:center"><span class="mi">auto_awesome</span><div class="body">This needs AI, on your own account. Sign in with OpenRouter, or add a key in Settings, AI help.</div><button type="button" class="ds-button is-small is-primary" id="ob-or">Sign in with OpenRouter</button></div></div>`}
    ${field("ob-text", "Your resume and anything else about your work", ob.resume, "textarea", "paste the text")}<label class="ds-button is-small" for="ob-file" tabindex="0" role="button"><span class="mi">upload_file</span> Or open files</label><input type="file" id="ob-file" accept=".pdf,.docx,.txt,.md,.htm,.html,text/plain" multiple hidden>
    <p class="muted small" style="margin:0">PDF, Word or text. Add as many as you like: a resume, a review, a brag list. They're read in this browser. A PDF fetches a small reader from jsDelivr first.</p></div>`, null, obFoot(obBtn("ob-back", "Back"), a ? `<button type="button" class="ds-button is-small is-primary" id="ob-draft"><span class="mi">auto_awesome</span> Draft my stories</button>` : ""), true);
  $("#ob-text").rows = 10; $("#ob-back").onclick = onboarding;
  $("#ob-file").onchange = async e => { for (const f of e.target.files) { try { const t = await fileText(f), el = $("#ob-text"); el.value = (el.value.trim() ? el.value.trim() + "\n\n" : "") + t; edMsg(`Read ${f.name}`, "muted"); } catch (x) { edMsg(x.message); } } e.target.value = ""; };
  if ($("#ob-or")) $("#ob-or").onclick = () => openRouterSignIn();
  if ($("#ob-draft")) $("#ob-draft").onclick = async e => {
    const btn = e.currentTarget, text = (ob.resume = $("#ob-text").value.trim()); if (!text) return edMsg("Paste your resume first.");
    const prompt = storiesPrompt(text.slice(0, 24000)); if (!await aiOK("resume", prompt)) return;
    btn.disabled = true; edMsg("Drafting, this takes a minute", "muted");
    try { const d = await aiJSON(prompt); ob.queue = (d.stories || []).filter(x => x && x.title); ob.i = 0; if (!ob.queue.length) throw new Error("No stories came back. Try again, or start from scratch."); obStory(); }
    catch (x) { btn.disabled = false; edMsg(x.message); }
  };
}
// One story at a time: a draft from the resume to keep or skip, or a blank one to write.
function obStory() {
  const review = ob.queue.length > 0, s = review ? ob.queue[ob.i] : {}, n = Object.keys(ob.stories).length;
  openDlg(review ? `Story ${ob.i + 1} of ${ob.queue.length}` : n ? `Story ${n + 1}` : "Your first story", review ? "Step 1 of 2. Read it, fix anything that isn't true, then keep it or skip it." : "Step 1 of 2. A time you made something better. What was going on, what you did, what changed. Numbers make it land.",
    `<div class="form">${field("e-title", "Title", s.title || "", "input", "a few words you'll recognize")}${REC_FIELDS.filter(([k]) => k !== "Follow-up").map(([k, hint]) => field("e-" + k, k, s[k] || "", "textarea", hint)).join("")}
    ${field("e-say", "Say it in a minute", s.say || "", "textarea", "optional, blank uses the Result. *Asterisks* mark key phrases")}</div>`, null,
    obFoot(review ? obBtn("ob-skip", "Skip") : n ? obBtn("ob-job", `Done, ${Core.packCounts({ stories: ob.stories }).replace(/ and .*/, "")}`) : obBtn("ob-back", "Back"),
      review ? obBtn("ob-keep", `<span class="mi">check</span> Keep`, true) : obBtn("ob-more", "Add another") + obBtn("ob-next", "Next: the job", true)), true);
  const keep = () => {
    const rec = { title: $("#e-title").value.trim(), say: $("#e-say").value.trim() };
    for (const [k] of REC_FIELDS) { const el = $("#e-" + k); if (el && el.value.trim()) rec[k] = el.value.trim(); }
    if (!rec.title) return edMsg("The story needs a title."), false;
    if (!rec.say && !rec.Result) return edMsg("Fill in the Result, or what you'd say."), false;
    if (!rec.say) delete rec.say;
    const miss = Core.storyNumbers(rec); if (miss.length) return edMsg(`It says ${miss.join(", ")}, which isn't in its record.`), false;
    let i = 1; while (ob.stories["S" + String(i).padStart(2, "0")]) i++; ob.stories["S" + String(i).padStart(2, "0")] = rec; return true;
  };
  const next = () => { ob.i++; if (ob.i < ob.queue.length) return obStory(); ob.queue = []; Object.keys(ob.stories).length ? obJob() : (obStory(), edMsg("Keep at least one, or write one.")); };
  if (review) { $("#ob-keep").onclick = () => keep() && next(); $("#ob-skip").onclick = next; return; }
  if ($("#ob-back")) $("#ob-back").onclick = onboarding; if ($("#ob-job")) $("#ob-job").onclick = obJob;
  $("#ob-more").onclick = () => keep() && obStory(); $("#ob-next").onclick = () => keep() && obJob();
}
function obJob() {
  const a = ai();
  openDlg("The job", "Step 2 of 2. The job you're preparing for. You can change all of it later on the Job page.", `<div class="form">
    ${reqFields()}<div class="two">${field("m-company", "Company", "", "input", a ? "blank: read from the posting" : "")}${field("m-role", "Role title", "", "input", a ? "blank: read from the posting" : "")}</div>${field("m-target", "Pay number", "", "input", "what you'll ask for, like $150K. The posting can't tell us this")}
    ${a ? `<label class="ds-check"><input type="checkbox" id="b-on" checked> Draft my answers, why-us and my questions with AI, from my stories and the posting</label>` : ""}
    <div id="ob-hand">${sec("By hand", a ? "used when AI is off" : "optional, fill in later on the Job page")}${field("m-why", "Why this company", "", "input", "one sentence with a number or a fact you can prove")}${[1, 2, 3].map(i => field("m-q" + i, i === 1 ? "Your questions for them" : "", "")).join("")}</div></div>`, null,
    obFoot(obBtn("ob-back", "Back"), `<button type="button" class="ds-button is-small is-primary" id="ob-finish"><span class="mi">check</span> Finish</button>`), true);
  wireReq();
  const sync = () => { $("#ob-hand").hidden = !!($("#b-on") && $("#b-on").checked); }; if ($("#b-on")) { $("#b-on").onchange = sync; sync(); }
  $("#ob-back").onclick = () => { ob.queue = []; obStory(); };
  $("#ob-finish").onclick = async e => {
    const btn = e.currentTarget, draft = !!$("#b-on") && $("#b-on").checked, v = id => $(id).value.trim(); let company = v("#m-company"), role = v("#m-role"), P, D;
    if (!draft && !company) return edMsg("Company name needed.");
    if (draft && !v("#r-text")) return edMsg("The posting's text is needed to draft from it. Upload the file or paste it.");
    if (draft) {
      const prompt = draftPrompt(v("#r-text"), ob.resume, Object.values(ob.stories).map(s => `${s.title}: ${s.Result || s.say || ""}`).join("\n")); if (!await aiOK("draft", prompt)) return;
      btn.disabled = true; edMsg("Drafting, this takes a minute", "muted");
      try { D = await aiJSON(prompt); } catch (x) { btn.disabled = false; return edMsg(x.message); }
      btn.disabled = false; company = company || String(D.company || "").trim(); role = role || String(D.role || "").trim();
      if (!company) return edMsg("The posting didn't name the company. Type it in.");
    }
    const pid = slug(company); if (!pid) return edMsg("Company name needed.");
    btn.disabled = true; const req = await readReq(pid); btn.disabled = false; if (typeof req === "string") return edMsg(req);
    P = Object.assign(D ? fromDraft(Object.assign(D, { role }), company, role || "Role", ob.stories) : blankPosting(company, role || "Role"), { req });
    if (v("#m-target")) P.target = v("#m-target");
    if (!D) { if (v("#m-why")) P.why_us.opener = v("#m-why"); [1, 2, 3].forEach(i => { if (v("#m-q" + i)) P.questions[i - 1] = v("#m-q" + i); }); }
    let pack = Core.freshPack(PACK, ob.stories, P), err = Core.merge(pack).error;
    if (err && draft) { P.extra = []; P.overrides = {}; err = Core.merge(pack).error; }  // the drafted answers broke a rule: keep why-us and the questions
    if (err) return edMsg("Not saved. " + err);
    // 3. The base answers, from the person's own stories. A draft is kept only if it passes the rules, and a failure here leaves the starter answers and their banner.
    if (draft) { const bits = pack.content.bits.filter(Core.draftable), prompt = basePrompt(bits, ob.stories);
      if (await aiOK("base", prompt)) { btn.disabled = true; edMsg("Now your answers, one more minute", "muted");
        try { const was = Object.fromEntries(bits.map(b => [b.id, b.opener])), n = Core.applyDrafts(pack, await aiJSON(prompt));
          if (n) for (const b of bits) if (b.opener === was[b.id]) b.starter = true;  // no story backed it: it's still the sample's, so keep it off the cards
          if (n === bits.length && !Core.merge(pack).error) delete pack.starter; } catch (x) {} btn.disabled = false; } }
    usePack(pack, { kind: "new" }, { "rh.posting": JSON.stringify(pid) });
  };
}

// First run: three lines on what this is, then straight into a drill.
function welcome() {
  const step = (icon, title, text) => `<div class="wstep"><span class="mi fill">${icon}</span><div><b>${title}</b><div class="muted">${text}</div></div></div>`;
  openDlg("subtext", "Hear what they're asking. Say what you mean.", `<div class="welcome">${step("translate", "Decode", "Every question has a real question under it. Each card shows both.")}${step("mic", "Drill", "Say the answer out loud. It's graded on a number up front, the time, no inside-voice phrases, and the exit line. Three clean passes and it's yours.")}${step("sensors", "Live", "On the call, one light and a feed. Each question that lands brings up its bit.")}${step("work", "Your job and your stories", "This is a sample for a made-up person. Add the job you're interviewing for in Job (the posting, your pay number, your questions) and your own stories in Stories. Everything stays in this browser.")}</div><p class="muted small">Listening needs Chrome or Edge and a microphone you allow. Safari's support is partial.</p>`, null,
    `<button type="button" class="ds-button is-small" id="w-how">How it works</button><span class="spacer"></span><button type="button" class="ds-button is-small is-primary" id="w-go"><span class="mi">mic</span> Start drilling</button>`);
}
// First run with no pack of your own: set it up (stories, then the job). With a pack but never opened: the three-line welcome.
if (!store.get("seen")) localStorage.getItem("rh.pack") ? welcome() : onboarding();
const loaded = store.get("loaded"); if (loaded) { localStorage.removeItem("rh.loaded"); toast(loaded); }
if (PACK.starter && !store.get("starterok")) { $("#note").innerHTML = `<div class="page"><div class="ds-card banner"><div class="row"><span class="mi">edit_note</span><div class="body">${BITS.some(b => b.starter) ? `${BITS.filter(b => b.starter).length} answers are still the sample's, written for a made-up person. They stay out of Drill and Live until you rewrite them: open each on the Map, then Edit.` : "Your answers start from the sample's, written for a made-up person. Make each one yours: open it on the Map, then Edit."}${ai() ? " Or let AI draft them from your stories, for you to check." : ""}</div>${aiBtn("base-draft", "Draft them", "these questions and your stories").replace("ds-button", "ds-button is-small")}<button type="button" class="ds-button is-icon is-small" id="base-x" aria-label="Dismiss"><span class="mi">close</span></button></div></div></div>`; $("#base-x").onclick = () => { store.set("starterok", 1); $("#note").innerHTML = ""; }; if ($("#base-draft")) $("#base-draft").onclick = draftBase; }
// Draft the base answers from the person's own stories. Each draft is kept only if it passes the rules (Core.applyDrafts). The sample's wording isn't sent.
function basePrompt(bits, stories = PACK.stories) {
  return `Write a job candidate's interview answers from their own stories. Return ONLY a JSON object keyed by answer id (no prose, no markdown):
{"<answer id>": {"opener": "ONE sentence of 15 words or fewer that contains a number from a story, with the key phrase wrapped in *asterisks*", "body": "two or three sentences, key phrases in *asterisks*", "truth": "one true line for a soft spot, or empty", "proof": ["ids of the stories used"]}}
Rules: use only facts, numbers and names in the stories. Never invent any. Leave an answer's id out when no story supports it. Each answer is 30 to 45 seconds spoken, first person. The opener is read at a glance on a live call, so keep it to 15 words and put the detail in the body. ${STYLE}
ANSWERS TO WRITE:
${JSON.stringify(bits.map(b => ({ id: b.id, title: b.title, asks: b.asks, real: b.real })))}
STORIES:
${Object.entries(stories || {}).map(([id, s]) => `${id}: ${s.title}. ${s.say || s.Result || ""}`).join("\n").slice(0, 12000)}`;
}
async function draftBase(e) {
  const btn = e.currentTarget, bits = PACK.content.bits.filter(Core.draftable), prompt = basePrompt(bits);
  if (!Object.keys(PACK.stories || {}).length) return toast("Add a story first. The drafts come from your stories.", "critical");
  if (!await aiOK("base", prompt)) return;
  btn.disabled = true; btn.innerHTML = `<span class="mi">auto_awesome</span> Drafting`;
  try {
    const d = await aiJSON(prompt), n = Core.applyDrafts(JSON.parse(JSON.stringify(PACK)), d);
    if (!n) throw new Error("None of the drafts passed the rules. Try again, or edit the answers on the Map.");
    if (commit(p => { Core.applyDrafts(p, d); if (n === bits.length) delete p.starter; }, btn, `Drafted ${n} of ${bits.length} answers. Read each one on the Map.`)) return;
  } catch (x) { toast(x.message, "critical"); }
  btn.disabled = false; btn.innerHTML = `<span class="mi">auto_awesome</span> Draft them`;
}
if (window.PACK_NOTE) { $("#note").innerHTML = `<div class="page"><div class="ds-card banner"><div class="row bad"><span class="mi">error</span><div class="body">${esc(window.PACK_NOTE)}</div><button type="button" class="ds-button is-icon is-small" aria-label="Dismiss"><span class="mi">close</span></button></div></div></div>`; $("#note button").onclick = () => { $("#note").innerHTML = ""; }; }
const boot = $("#boot"); if (boot) { boot.classList.add("done"); setTimeout(() => boot.remove(), 500); }
