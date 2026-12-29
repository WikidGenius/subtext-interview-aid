// Subtext core: pure logic, no DOM. Runs in the page (as the Core global) and in Node (tests/core.test.js).
const Core = (() => {
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  // Numbers and ranges: $570M, 20% to 12.5%, 4.6x, 31,000, "40% to over 75%".
  const NUMR = /\$?\d[\d,.]*\d?\s?(?:%|K|M|B|x)?(?:\s(?:to|and)\s(?:about\s|over\s|under\s)?\$?\d[\d,.]*\d?\s?(?:%|K|M|B|x)?)?/g;
  const MARKR = /\*(.+?)\*/g;
  const ANCHR = new RegExp("\\*(.+?)\\*|(" + NUMR.source + ")", "g");
  // Anchors: *phrases* marked in content get a highlight, numbers get bold.
  const mark = t => esc(t).replace(MARKR, "<mark>$1</mark>").replace(NUMR, m => `<b class="num">${m}</b>`);
  const plain = t => String(t).replace(/\*/g, "");
  const anchors = b => { const out = [], t = (b.opener || "") + " " + (b.body || ""); let m; ANCHR.lastIndex = 0; while ((m = ANCHR.exec(t))) out.push(m[1] || m[2]); return out; };

  const NUM = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|million|billion|half|double|triple|zero)\b/i;
  const words = t => String(t).trim().split(/\s+/).filter(Boolean);
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9$%. ]/g, " ").replace(/\s+/g, " ").trim();

  // Did the answer contain the anchor? Numbers by their digits; phrases by substring (strict) or by most of their words (loose).
  // Spoken numbers and written ones match: "ten months" and "10 months" are the same phrase.
  const NUMW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
  const digits = t => t.replace(/[a-z]+/g, w => w in NUMW ? String(NUMW[w]) : w);
  function hitAnchor(a, text, strict = true) {
    const n = digits(norm(text));
    if (/\d/.test(a)) return (a.match(/\d[\d,.]*\d|\d/g) || []).every(d => n.includes(d.replace(/,/g, "")));
    const p = digits(norm(a)); if (n.includes(p)) return true;
    if (strict) return false;
    const w = p.split(" ").filter(x => x.length > 2); return w.length > 0 && w.filter(x => n.includes(x)).length >= Math.ceil(w.length * 0.6);
  }
  const coverage = (target, text, strict) => anchors(target).map(a => ({ a, ok: hitAnchor(a, text, strict) }));

  const compileBanned = banned => banned.map(b => ({ re: new RegExp(b.re, "i"), label: b.label }));
  // Ways to end an answer. Drill rotates through them after the pack's own line, and any of them passes.
  const EXITS = ["That's the headline. Happy to go into detail.", "I'll stop there. What would you like more on?", "That's the gist. Which part should I expand?", "Happy to go deeper on any of that."];
  const EXITKEY = "the headline|stop there|the gist|go deeper|into detail|more detail";
  const exits = own => [own, ...EXITS].filter(Boolean);
  // Grade one spoken bit. checks: number in the first 15 words, under the limit, no inside-voice phrases, ended on the exit line (or one number for comp).
  function grade(bit, text, seconds, { banned, exitKey }) {
    const w = words(text), first = w.slice(0, 15).join(" "), last = w.slice(-15).join(" ");
    const hits = banned.filter(b => b.re.test(text)).map(b => b.label);
    const max = bit.max || 45;
    const checks = [
      ...(bit.num === false ? [] : [{ ok: NUM.test(first), label: "Number in the opener", detail: NUM.test(first) ? "" : "The first sentence had no number." }]),
      { ok: seconds <= max, label: `Under ${max} seconds`, detail: `${seconds.toFixed(0)}s` },
      { ok: hits.length === 0, label: "No inside-voice phrases", detail: hits.join(", ") },
    ];
    if (bit.exit !== "") { const ok = new RegExp(exitKey + "|" + EXITKEY, "i").test(last); checks.push({ ok, label: "Ended on an exit line", detail: ok ? "" : "Your last sentence wasn't an exit line." }); }
    else if (bit.id === "comp") checks.push({ ok: (text.match(/\d+/g) || []).length <= 1, label: "One number, then stop", detail: "" });
    return { checks, pass: checks.every(c => c.ok), hits };
  }

  // Routing: word overlap with each bit's questions, keys and title, minus stop words. A key phrase counts three.
  const STOP = new Set("a an the and or of to in on at for with about me my you your your's yours i we it is are do does did have has had would could can tell us this that what how why when where like bit little some any more so be been was were there here into from as if".split(" "));
  const bagOf = b => new Set([...(b.asks || []), ...(b.keys || []), b.title || ""].join(" ").toLowerCase().replace(/[^a-z0-9%$ ]/g, " ").split(/\s+/).filter(x => x.length > 2 && !STOP.has(x)));
  const isFollowup = (t, follow) => { const n = t.toLowerCase().replace(/[^a-z0-9%$' ]/g, " ").replace(/\s+/g, " ").trim(); return words(n).length <= 12 && follow.some(k => n.includes(k)); };
  // Every answer that scores at least 2 (two overlapping words, or one key phrase worth 3), best first. Never a lone common word.
  function scores(utterance, bits) {
    const w = words(String(utterance).toLowerCase().replace(/[^a-z0-9%$' ]/g, " ")); if (w.length > 25 || w.length < 3) return [];  // questions are short; answers are long
    const t = w.join(" ");
    return bits.map(b => { const bag = b.bag || (b.bag = bagOf(b)); return { b, n: w.filter(x => bag.has(x)).length + 3 * (b.keys || []).filter(k => t.includes(k)).length }; }).filter(x => x.n >= 2).sort((x, y) => y.n - x.n);
  }
  // The answer a question lands on: the clear winner, or nothing on a tie.
  const route = (utterance, bits) => { const s = scores(utterance, bits); return s.length && !(s[1] && s[1].n === s[0].n) ? s[0].b : null; };
  // The runners-up, for the "Or" buttons on a Live card.
  const rank = (utterance, bits) => scores(utterance, bits).map(x => x.b);

  // ---------- Live's card logic: given what they just said, which answer to cue, if any. ----------
  // A cue needs a reason: they asked you something (ASKS), or they described a need you have an answer for (NEEDS, several of its words).
  // Whole words only. A card is cued once per call. While you're the one asking, only a direct question brings a card.
  // ponytail: phrase lists, not understanding. A question worded outside ASKS and INTENT is missed. Upgrade path: an in-browser model that matches by meaning. Score changes with tools/replay.js.
  const ASKS = /\b(tell me|walk me through|talk me through|give you the floor|let's talk|let's (\w+ ){0,3}(start|walk|go|run) through|how about|what about|wanted to (\w+ ){0,3}(verify|confirm|ask|check)|were you|are you|have you|do you|did you|can you|could you|would you|how do you|how did you|how would you|how are you|how \w+ (is|are|was) your|how (familiar|comfortable|experienced) are you|what's your|what is your|what are your|what would you|why did you|why are you|why do you|why'd you|what made you|what was driving|what drove you|what's got you|what got you|what drew you|what brought you|give me|what questions|any questions|love to (\w+ ){0,3}(hear|get|know|learn|understand|give you))\b/;
  // A need only cues a card near the start of their turn. Past about a minute of them talking with no question, it's a pitch about the role, and cards that change while you listen are noise. The question at the end still brings its card.
  const PITCH = 150;
  const NEEDS = /\b(looking for|we need|need somebody|need someone|somebody (who|that)|someone (who|that))\b/;
  const MYASK = /\?|\b(is there|are there|is that right|what's the|what is the|what are the|who does|how does|how many)\b/;
  // How recruiters and interviewers word the standard questions, by answer id. A pack's own keys add to these.
  const VAGUE = new Set("use used using tool experience work worked working role thing think kind sort example time".split(" "));
  const TOOLS = ["tech stack", "tools you've used", "tools that you've used", "tools have you used", "tools you use", "what tools", "which tools", "what systems", "which systems"];
  const INTENT = {
    crm: TOOLS, stack: TOOLS, tools: TOOLS,
    comp: ["base salary", "salary range", "posting range", "pay range", "on a base", "compensation expectations", "salary expectations"],
    leave: ["active on the market", "actively looking", "on the market", "what has you looking", "why are you exploring", "open to a move", "why'd you leave", "why did you leave", "made you leave", "desire to move", "decision to leave", "decision to move"],
    whyus: ["what interests you", "interested or excited", "excited about", "interested in this role", "drew you to", "brought you to us"],
    close: ["what questions", "questions can i answer", "questions do you have", "questions for us"],
    intro: ["tell me about yourself", "walk me through your background", "walk me through your resume", "through your resume", "through your career", "about yourself"],
  };
  const stem = w => w.length > 3 ? w.replace(/s$/, "") : w;
  const clean = t => String(t).toLowerCase().replace(/[‘’]/g, "'").replace(/\byou know\b/g, " ");
  const toks = t => clean(t).replace(/[^a-z0-9%$ ]/g, " ").split(/\s+/).filter(Boolean).map(stem);
  // The keyword library: names in the stories (HubSpot, SAP, Gong) and the stories that use them. A name has a capital inside the word, or is all capitals,
  // or is capitalised inside a sentence and never written in lowercase anywhere in the stories (so "Plan" in "Value Creation Plan" isn't one). A name in more than a third of the stories (an employer) says nothing about which story, so it's left out.
  // ponytail: one-word names only, so "Power BI" and "Quote Builder" aren't in it. Add phrases if a call misses on one.
  const NOTNAME = new Set("jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december vp svp ceo cfo cro hq us usa uk fy q1 q2 q3 q4 finance sales americas lesson ai crm erp api sql kpi roi arr nrr grr saas b2b smb icp okr".split(" "));
  // weak (optional Set) collects the names that are only Title Case words ("Homes" in a company name, "Builder" in a product). They can be everyday words out loud.
  function library(stories, weak) {
    const lib = {}, ids = Object.keys(stories || {}), textOf = st => [st.title, st.say, ...Object.values(st.db || {})].filter(Boolean).join(". ").replace(/\*/g, "");
    const lower = new Set(ids.flatMap(id => textOf(stories[id]).match(/\b[a-z][a-z0-9]*\b/g) || []).map(stem));
    for (const id of ids) { const st = stories[id], text = textOf(st);
      for (const m of text.matchAll(/[A-Za-z][A-Za-z0-9]*/g)) { const w = m[0], mid = m.index > 1 && !/[.?!:\n•*-]\s*$/.test(text.slice(0, m.index));
        const k = stem(w.toLowerCase());
        if (!(/[a-z][A-Z]/.test(w) || /^[A-Z][A-Z0-9]+$/.test(w) || mid && /^[A-Z][a-z]/.test(w) && !lower.has(k))) continue;
        if (weak && !/[a-z][A-Z]|^[A-Z][A-Z0-9]+$/.test(w)) weak.add(k); else if (weak) weak.strong = (weak.strong || new Set()).add(k);
        if (k.length < 3 || STOP.has(k) || NOTNAME.has(k) || /^fy\d|^\d/.test(k)) continue;
        const e = (lib[k] = lib[k] || {}); e[id] = (e[id] || 0) + (st.title && new RegExp("\\b" + w + "\\b").test(st.title) ? 5 : 1); } }
    // An employer ("At Acme I built") is in too many stories to point at one. Stories open that way, so a name after "At" in three or more is one.
    const at = {}; for (const id of ids) for (const k of new Set([...textOf(stories[id]).matchAll(/\bAt ([A-Z][A-Za-z0-9]*)/g)].map(m => stem(m[1].toLowerCase())))) at[k] = (at[k] || 0) + 1;
    for (const k of Object.keys(lib)) if (at[k] >= 3 || Object.keys(lib[k]).length > Math.max(3, ids.length / 3)) delete lib[k];
    return lib;
  }
  // The names a posting uses, checked against the stories: the ones a story backs up, and the ones no story mentions.
  // A gap is only called for a tool on this list: a real posting's capitalised words are mostly headings and bullet verbs, not tools.
  // ponytail: a fixed list, so a tool that isn't on it is never shown as a gap. Add names as postings turn them up.
  const KNOWN = new Set(("salesforce hubspot dynamics netsuite sap oracle workday zoho pipedrive marketo pardot eloqua outreach salesloft gong chorus clari aviso kluster gainsight totango churnzero catalyst " +
    "zendesk intercom freshdesk servicenow jira asana confluence notion slack airtable smartsheet zuora chargebee stripe recurly quickbooks xero anaplan adaptive pigment " +
    "tableau looker sigma powerbi qlik domo metabase redash amplitude mixpanel heap pendo segment snowflake bigquery redshift databricks dbt fivetran airflow excel sql python " +
    "clay zoominfo apollo 6sense demandbase leandata cpq docusign pandadoc highspot seismic gusto greenhouse lever bamboohr figma github aws azure gcp kubernetes docker terraform meddic meddpicc bant").split(" ").map(stem));
  function fit(text, stories, skip = "") {
    const lib = library(stories), no = new Set(toks(skip)), have = [], gap = [], seen = new Set();
    for (const m of (text || "").matchAll(/[A-Za-z][A-Za-z0-9]*/g)) { const k = stem(m[0].toLowerCase()), e = lib[k]; if (seen.has(k) || no.has(k) || !(e || KNOWN.has(k) && /^[A-Z]/.test(m[0]))) continue; seen.add(k);
      e ? have.push({ name: m[0], ids: Object.keys(e).sort((x, y) => e[y] - e[x]) }) : gap.push(m[0]); }
    return { have, gap };
  }
  function tracker(bits, { company = "", stories = null } = {}) {
    const weak = new Set(), lib = library(stories, weak); for (const k of [...(weak.strong || []), ...KNOWN]) weak.delete(k);  // a known tool is never an everyday word
    // A question that names something the answer's opening line doesn't: the story that's most about it, from the answer's own stories first.
    const named = (tk, b) => { const has = new Set(toks(plain(b.opener || "")));
      for (const k of [...tk, ...tk.map((w, i) => w + (tk[i + 1] || ""))]) { const e = lib[k]; if (!e || has.has(k)) continue;
        const own = (b.proof || []).filter(id => e[id]), pool = own.length ? own : Object.keys(e);
        if (!own.length && weak.has(k)) continue; /* an everyday-looking word only leads to a story this answer already rests on */ return pool.sort((x, y) => e[y] - e[x])[0]; }
      return null; };
    const key = k => " " + toks(k).join(" ") + " ";
    const B = bits.map(b => ({ b, bag: new Set(toks([...(b.asks || []), ...(b.keys || []), b.title || ""].join(" ")).filter(x => x.length > 2 && !STOP.has(x) && !VAGUE.has(x))),
      keys: [...(b.keys || []), ...(INTENT[b.id] || [])].map(key).filter(k => k.trim()) }));
    // The company's name, as a speech model may hear it ("bright line" for Brightline): one or two words that start the same and run about as long.
    const co = clean(company).replace(/[^a-z0-9]/g, ""), pre = co.slice(0, Math.ceil(co.length * 0.6));
    const co1 = stem(clean(company).split(/[^a-z0-9]+/).filter(Boolean)[0] || "");  // "Lumen" for Lumen Health, when it's long enough to be a name
    const isUs = tk => co.length > 2 && (co1.length > 4 && co1 !== co && tk.includes(co1)) || co.length > 2 && tk.some((w, i) => [w, w + (tk[i + 1] || "")].some(x => co.length < 6 ? x === co : x.startsWith(pre) && Math.abs(x.length - co.length) <= 2));
    const df = {}; for (const x of B) for (const w of x.bag) df[w] = (df[w] || 0) + 1;
    // n: rare shared words count most, a key phrase counts 3. wide: how many different words matched.
    const score = (tk, asked) => { const t = " " + tk.join(" ") + " ", seen = new Set(tk), us = asked && isUs(tk);
      return B.map(x => { const hit = [...seen].filter(w => x.bag.has(w)), ks = x.keys.filter(k => t.includes(k));
        return { b: x.b, n: hit.reduce((s, w) => s + 1 / df[w], 0) + 3 * ks.length + (us && x.b.id === "whyus" ? 3 : 0), wide: new Set([...hit, ...ks.flatMap(k => k.trim().split(" "))]).size }; }).sort((p, q) => q.n - p.n); };
    const best = (tk, min, asked) => { const s = score(tk, asked); return s[0] && s[0].n >= min && !(s[1] && s[1].n === s[0].n) ? s[0] : null; };
    const st = { ctx: [], shown: new Set(), led: new Set(), asking: false, last: -1e9, tail: "", run: 0 };
    // "Why Acme?" has no asking phrase. A short sentence that opens on "why" and names the company, the role or "us" is the why-us question.
    const whyUs = B.find(x => x.b.id === "whyus"), WHY = /^\W*((so|and|okay|ok|but|now|then|alright|right|well|great|good|cool|got it)\W+)*why\s+(.*)$/, HERE = /^(us|here|this (role|job|company|team|position|one))\b/;
    const show = (b, kind, at) => { if (kind === "question") st.run = 0; if (st.shown.has(b.id)) return kind === "question" ? { bit: b, kind, again: true } : null; st.shown.add(b.id); st.last = at; return { bit: b, kind }; };
    return {
      state: st, score: text => score(toks(text), true),
      // What they said, a sentence or a few. Returns {bit, kind: "question" | "topic", again} or null.
      their(text, at = Date.now()) {
        let out = null;
        // ponytail: a punctuated chunk that ends mid-sentence is held and joined to the next one, so a question cut in two by the 12-second cap still reads whole. If the speech model drops the last full stop at a real pause, that sentence waits for their next words.
        const parts = (st.tail + " " + text).match(/[^.?!]+[.?!]*/g) || []; st.tail = "";
        if (/[.?!]/.test(text) && parts.length && !/[.?!]\s*$/.test(text)) st.tail = parts.pop();
        for (const s of parts) {
          const tk = toks(s); if (!tk.length) continue;
          st.ctx = st.ctx.concat(tk).slice(-70); st.run += tk.length;
          // A cue with nothing after it is a question still on its way ("can you"): wait for the rest.
          const c = clean(s), cues = [...c.matchAll(new RegExp(ASKS.source, "g"))].filter(m => toks(c.slice(m.index + m[0].length)).length > 0);
          const why = !cues.length && whyUs && tk.length <= 8 && c.trim().match(WHY);
          if (why && (HERE.test(why[3]) || isUs(tk))) { st.asking = false; out = show(whyUs.b, "question", at) || out; }
          else if (cues.length) {  // the question itself first, from its cue on; if it names no topic ("does that fit?"), what led up to it
            const direct = cues.map(m => best(toks(c.slice(m.index)), 2, true)).find(Boolean), hit = direct || best(st.ctx, 2.5, true);
            // No answer fits the question itself, but it names something a story is about: show that story on its own.
            if (!direct) { const sid = named(toks(c), {}); if (sid && !st.led.has(sid) && !(hit && (hit.b.proof || []).includes(sid))) { st.led.add(sid); st.last = at; out = { bit: null, kind: "question", story: sid }; continue; } }
            if (!hit) continue;
            st.asking = hit.b.id === "close";
            const sid = named(toks(c), hit.b);
            if (sid && !st.led.has(sid)) { st.led.add(sid); st.shown.add(hit.b.id); st.last = at; out = { bit: hit.b, kind: "question", story: sid }; }
            else out = show(hit.b, "question", at) || out;
          } else if (!st.asking && st.run <= PITCH && at - st.last > 15000 && NEEDS.test(st.ctx.slice(-60).join(" "))) {
            const hit = best(st.ctx.slice(-60), 2.5); if (hit && hit.wide >= 3) out = show(hit.b, "topic", at) || out;
          }
        }
        return out;
      },
      // What you said. A question of yours means they're about to answer you, not ask you.
      mine(text) { if (words(text).length < 4) return; st.ctx = []; st.run = 0; if (MYASK.test(clean(text))) st.asking = true; },
    };
  }

  // Session review: turns longer than 15 words count as answers (the mic can't tell who's talking).
  function summary(turns, banned, limit = 45) {
    const ans = turns.filter(t => words(t.text).length > 15); if (!ans.length) return null;
    const all = ans.map(t => t.text).join("\n");
    const hits = banned.map(b => { const m = [...all.matchAll(new RegExp(b.re.source, "gi"))]; return { label: b.label, n: m.length, q: m.length ? all.slice(Math.max(0, m[0].index - 40), m[0].index + 50).replace(/\s+/g, " ") : "" }; }).filter(h => h.n);
    const first = t => words(t.text).slice(0, 10).join(" ") + "...";
    return { n: ans.length, longest: Math.max(...ans.map(t => t.secs)), hits,
      long: ans.filter(t => t.secs > limit).map(t => ({ first: first(t), secs: t.secs })),
      noNum: ans.filter(t => !NUM.test(words(t.text).slice(0, 15).join(" "))).map(t => ({ first: first(t) })) };
  }
  // What was said after each feed card, up to the next card.
  // After a call: the answers to drill next. An answer that came up and got no reply, one whose opener lost a key phrase, or one that landed under half of them.
  // Nobody says every phrase on a real call, so a strong opener with part of the rest doesn't count as a miss. target(item) is what the card showed.
  function review(feed, turns, target, strict) {
    const rows = {};
    feed.forEach((item, i) => { if (!item.bit) return; const t = target(item), said = saidAfter(feed, i, turns), miss = c => c.filter(x => !x.ok).map(x => plain(x.a).trim());
      const all = coverage(t, said, strict), top = miss(coverage({ opener: t.opener }, said, strict)), m = miss(all);
      if (!said || top.length || m.length * 2 > all.length) rows[item.bit.id] = { id: item.bit.id, miss: said ? [...new Set([...top, ...m])].slice(0, 2) : [], none: !said }; else delete rows[item.bit.id]; });
    return Object.values(rows);
  }
  // An opener is the one line read at a glance on a call. Past about 15 words it stops being a glance.
  const OPENER_MAX = 15, openerWords = b => words(plain(b.opener || "")).length;
  const saidAfter = (feed, i, turns) => { const end = feed[i + 1] ? feed[i + 1].at : Infinity; return turns.filter(t => t.at >= feed[i].at && t.at < end).map(t => t.text).join(" "); };

  // ---------- The pack: one JSON object, validated here before the app uses it or saves a change. ----------
  // {content: {exit, exitKey, clusters, followup, banned, how, bits}, stories: {ID: {title, say, Situation, Action, Result, Follow-up, Lesson}}, postings: {id: posting}}
  const REC = ["Result", "Situation", "Action", "Follow-up", "Lesson"];
  const BIT_FIELDS = ["id", "cluster", "title", "asks", "real", "opener", "body", "exit", "proof", "keys", "max", "drill", "truth"];
  const nums = s => new Set((String(s).replace(/,/g, "").match(/\d[\d.]*\d|\d/g) || []));
  // Every number spoken in a story must appear in its record (rounded forms like 31,000 for 31,302 pass). No record, no check.
  function storyNumbers(st) {
    const have = [...nums(REC.map(k => st[k] || "").join(" "))]; if (!have.length) return [];
    return [...nums(plain(st.say || ""))].filter(n => !have.includes(n) && !have.some(h => { const r = n.replace(/0+$/, ""); return r.length >= 2 && h.startsWith(r); }));
  }
  const fill = (s, f) => String(s).replace(/\{(\w+)\}/g, (m, k) => k in f ? f[k] : m);
  // The posting over the base bits: whyus takes the posting's opener and body, comp fills {target} and {fallback}, overrides replace fields, extra bits append.
  function mergePosting(P, C, stories) {
    const pid = P.id, bad = m => { throw new Error(`${P.name || pid}: ${m}`); };
    const clusters = new Set(C.clusters.map(c => c.id)), over = P.overrides || {};
    const f = { why_opener: (P.why_us || {}).opener || "", why_body: (P.why_us || {}).body || "", target: P.target || "", fallback: P.fallback || "" };
    const bits = JSON.parse(JSON.stringify(C.bits.concat(P.extra || []))).map(b => {
      for (const k of ["opener", "body"]) if (b[k]) b[k] = fill(b[k], f);
      Object.assign(b, over[b.id] || {});
      b = Object.assign({ exit: C.exit, drill: true, max: 45, body: "", proof: [], keys: [] }, b);
      if (!clusters.has(b.cluster)) bad(`"${b.title || b.id}" has an unknown cluster.`);
      if (b.drill && b.id !== "comp" && !NUM.test(b.opener || "")) bad(`the opener of "${b.title || b.id}" needs a number.`);
      if (/\{\w+\}/.test(b.opener + b.body)) bad(`"${b.title || b.id}" has an unfilled placeholder.`);
      if (!(b.asks || []).length || !b.real) bad(`"${b.title || b.id}" needs a question and the real question under it.`);
      for (const sid of b.proof) if (!stories[sid]) bad(`"${b.title || b.id}" names story ${sid}, which doesn't exist.`);
      if (b.truth && C.banned.some(r => new RegExp(r.re, "i").test(b.truth))) bad(`the true line of "${b.title || b.id}" uses an inside-voice phrase.`);
      return b;
    });
    const ids = bits.map(b => b.id); if (new Set(ids).size !== ids.length) bad("two answers share an id.");
    if ((P.questions || []).length !== 3) bad("it needs exactly three questions for them.");
    for (const [id, o] of Object.entries(over)) { if (!ids.includes(id)) bad(`an override names answer "${id}", which doesn't exist.`); if (Object.keys(o).some(k => !BIT_FIELDS.includes(k))) bad(`the override on "${id}" has an unknown field.`); }
    for (const r of P.rapport || []) if (!r.who || !r.src) bad("each rapport row needs who and a source.");
    if (P.kill && !ids.includes(P.kill)) bad("the kill question names an answer that doesn't exist.");
    return { id: pid, name: P.name, company: P.company, role: P.role, about: P.about || "", req: P.req || null, rapport: P.rapport || [], round: P.round || "", questions: P.questions, kill: P.kill || "", bits };
  }
  // Returns {data} for the app, or {error} with the first rule it broke, in words.
  function merge(pack) {
    try {
      const C = pack.content, S = pack.stories || {};
      for (const r of C.banned) new RegExp(r.re);
      const stories = {};
      for (const [sid, st] of Object.entries(S)) {
        if (!st.title) throw new Error(`Story ${sid} needs a title.`);
        const miss = storyNumbers(st); if (miss.length) throw new Error(`Story "${st.title}" says ${miss.join(", ")}, which isn't in its record.`);
        stories[sid] = { title: st.title, say: st.say || st.Result || st.title, db: Object.fromEntries(REC.filter(k => st[k]).map(k => [k, st[k]])) };
      }
      const postings = Object.values(pack.postings || {}).sort((a, b) => a.id < b.id ? -1 : 1).map(P => mergePosting(P, C, S));
      if (!postings.length) throw new Error("The pack needs at least one interview.");
      return { data: { postings, clusters: C.clusters, banned: C.banned, exit: C.exit, exitKey: C.exitKey, how: C.how, stories, followup: C.followup, about: pack.about || "" } };
    } catch (e) { return { error: e.message }; }
  }

  // ---------- Google Sheet <-> pack. A Sheet is one tab per table, a header row, one row per item. ----------
  // Lists sit one item per line in a cell; proof is story ids split by commas. Answers rows with a posting
  // either change a shared answer (same id, only the filled cells) or add one for that interview (new id).
  const SHEET = {
    Settings: ["key", "value"],
    Groups: ["id", "name", "icon", "color", "col"],
    Answers: ["posting", "id", "group", "title", "asks", "real", "opener", "body", "truth", "exit", "proof", "keys", "max", "drill"],
    Stories: ["id", "title", "say", "Situation", "Action", "Result", "Follow-up", "Lesson"],
    Postings: ["id", "name", "company", "role", "about", "notes", "target", "fallback", "why opener", "why body", "kill", "question 1", "question 2", "question 3", "req url", "req text", "round"],
    Rapport: ["posting", "who", "fact", "use", "src", "round"],
    Phrases: ["kind", "text", "label"],
  };
  const ANS = { group: "cluster" }, LINES = ["asks", "keys"], NONE = "(none)";  // (none): deliberately empty, e.g. an answer with no exit line
  const lines = v => String(v).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  function bitToRow(b, posting) {
    const cell = k => { const v = b[ANS[k] || k]; if (v === undefined) return ""; if (LINES.includes(k)) return v.join("\n"); if (k === "proof") return v.join(", "); if (k === "drill") return v ? "TRUE" : "FALSE"; return v === "" ? NONE : String(v); };
    return SHEET.Answers.map(k => k === "posting" ? posting : cell(k));
  }
  function packToSheet(pack) {
    const C = pack.content, P = Object.values(pack.postings || {});
    const ans = C.bits.map(b => bitToRow(b, ""));
    for (const p of P) {
      for (const [id, o] of Object.entries(p.overrides || {})) ans.push(bitToRow(Object.assign({ id }, o), p.id));
      for (const b of p.extra || []) ans.push(bitToRow(b, p.id));
    }
    const req = p => p.req || {};
    return {
      Settings: [SHEET.Settings, ["about", pack.about || ""], ["exit", C.exit], ["exitKey", C.exitKey]],
      Groups: [SHEET.Groups, ...C.clusters.map(c => SHEET.Groups.map(k => String(c[k] ?? "")))],
      Answers: [SHEET.Answers, ...ans],
      Stories: [SHEET.Stories, ...Object.entries(pack.stories || {}).map(([id, s]) => SHEET.Stories.map(k => k === "id" ? id : s[k] || ""))],
      Postings: [SHEET.Postings, ...P.map(p => [p.id, p.name, p.company, p.role, p.about || "", (p.notes || []).join("\n"), p.target || "", p.fallback || "", (p.why_us || {}).opener || "", (p.why_us || {}).body || "", p.kill || "", ...[0, 1, 2].map(i => (p.questions || [])[i] || ""), req(p).url || "", req(p).text || "", p.round || ""])],
      Rapport: [SHEET.Rapport, ...P.flatMap(p => (p.rapport || []).map(r => [p.id, r.who || "", r.fact || "", r.use || "", r.src || "", r.round || ""]))],
      Phrases: [SHEET.Phrases, ...C.followup.map(t => ["followup", t, ""]), ...C.how.map(t => ["how", t, ""]), ...C.banned.map(r => ["banned", r.re, r.label])],
    };
  }
  // tabs: {TabName: [[header...], [row...]]} as the Sheets API returns them (short rows, strings).
  // Returns {pack} or {error} naming the tab and row, after the same rules as a pack file (merge).
  function sheetToPack(tabs) {
    const where = [];  // [tab, row, text that merge errors quote]
    const read = name => {
      const t = tabs[name]; if (!t || !t.length) throw new Error(`The Sheet needs a tab named ${name}.`);
      const head = t[0].map(h => String(h).trim().toLowerCase());
      const col = SHEET[name].map(h => { const i = head.indexOf(h.toLowerCase()); if (i < 0 && h === "round") return -1; /* added later: a Sheet made before rounds still loads */ if (i < 0) throw new Error(`${name}: the header row needs a "${h}" column.`); return i; });
      return t.slice(1).map((r, i) => ({ n: i + 2, v: Object.fromEntries(SHEET[name].map((h, j) => [h, String(r[col[j]] ?? "").trim()])) })).filter(r => Object.values(r.v).some(Boolean));
    };
    const at = (tab, n) => `${tab}, row ${n}`;
    try {
      const set = Object.fromEntries(read("Settings").map(r => [r.v.key, r.v.value]));
      const phrases = read("Phrases");
      const C = {
        exit: set.exit || "", exitKey: set.exitKey || "",
        clusters: read("Groups").map(({ v }) => ({ id: v.id, name: v.name, icon: v.icon, color: v.color, col: +v.col || 0 })),
        followup: phrases.filter(r => r.v.kind === "followup").map(r => r.v.text),
        how: phrases.filter(r => r.v.kind === "how").map(r => r.v.text),
        banned: phrases.filter(r => r.v.kind === "banned").map(r => { try { new RegExp(r.v.text); } catch (e) { throw new Error(`${at("Phrases", r.n)}: "${r.v.text}" isn't a valid pattern.`); } return { re: r.v.text, label: r.v.label }; }),
        bits: [],
      };
      for (const r of phrases) if (!["followup", "how", "banned"].includes(r.v.kind)) throw new Error(`${at("Phrases", r.n)}: kind must be followup, how or banned.`);
      const stories = {};
      for (const { n, v } of read("Stories")) {
        if (!v.id) throw new Error(`${at("Stories", n)}: needs an id.`);
        if (stories[v.id]) throw new Error(`${at("Stories", n)}: id ${v.id} is used twice.`);
        stories[v.id] = Object.fromEntries(SHEET.Stories.slice(1).filter(k => v[k]).map(k => [k, v[k]]));
        where.push(["Stories", n, v.id], ["Stories", n, v.title]);
      }
      const postings = {};
      for (const { n, v } of read("Postings")) {
        if (!v.id) throw new Error(`${at("Postings", n)}: needs an id.`);
        if (postings[v.id]) throw new Error(`${at("Postings", n)}: id ${v.id} is used twice.`);
        postings[v.id] = { id: v.id, name: v.name, company: v.company, role: v.role, about: v.about, notes: lines(v.notes), target: v.target, fallback: v.fallback, why_us: { opener: v["why opener"], body: v["why body"] }, kill: v.kill, questions: [v["question 1"], v["question 2"], v["question 3"]].filter(Boolean), round: v.round || "", rapport: [], overrides: {}, extra: [], req: v["req url"] || v["req text"] ? { url: v["req url"], text: v["req text"] } : null };
        where.push(["Postings", n, v.name + ":"], ["Postings", n, v.id + ":"]);
      }
      const pid = (tab, n, id) => { if (!postings[id]) throw new Error(`${at(tab, n)}: posting ${id} isn't on the Postings tab.`); return postings[id]; };
      for (const { n, v } of read("Rapport")) pid("Rapport", n, v.posting).rapport.push(Object.assign({ who: v.who, fact: v.fact, use: v.use, src: v.src }, v.round ? { round: v.round } : {}));
      const rows = read("Answers"), shared = new Set(rows.filter(r => !r.v.posting).map(r => r.v.id));
      for (const { n, v } of rows) {
        if (!v.id) throw new Error(`${at("Answers", n)}: needs an id.`);
        const b = {};
        for (const k of SHEET.Answers.slice(1)) {
          const x = v[k]; if (!x) continue;
          if (k === "max" && !(+x > 0)) throw new Error(`${at("Answers", n)}: max must be a number of seconds.`);
          b[ANS[k] || k] = LINES.includes(k) ? lines(x) : k === "proof" ? x.split(",").map(s => s.trim()).filter(Boolean) : k === "max" ? +x : k === "drill" ? /^(true|yes|1|x)$/i.test(x) : x === NONE ? "" : x;
        }
        where.push(["Answers", n, `"${v.title || v.id}"`]);
        if (!v.posting) { C.bits.push(b); continue; }
        const P = pid("Answers", n, v.posting);
        if (shared.has(v.id)) { delete b.id; P.overrides[v.id] = b; } else P.extra.push(b);
      }
      const pack = { subtextPack: 1, about: set.about || "", content: C, stories, postings };
      const err = merge(pack).error;
      if (err) { const w = ["Answers", "Stories", "Postings"].map(t => where.find(([tab, , s]) => tab === t && s && s.length > 1 && err.includes(s))).find(Boolean); throw new Error(w ? `${at(w[0], w[1])}: ${err}` : err); }
      return { pack };
    } catch (e) { return { error: e.message }; }
  }

  // A new person's first pack: the sample's base answers and phrases (marked starter, to rewrite in their words),
  // their own stories, and their first job. Proof that points at a sample story is dropped.
  function freshPack(sample, stories, posting) {
    const content = JSON.parse(JSON.stringify(sample.content));
    for (const b of content.bits) if (b.proof) b.proof = b.proof.filter(id => stories[id]);
    return { subtextPack: 1, about: "", starter: true, content, stories, postings: { [posting.id]: posting } };
  }
  // AI drafts for the base answers, {id: {opener, body, truth, proof}}. A draft is kept only if the pack still passes the rules with it.
  // Answers that take a job's own text ({why_opener}, {target}) and the stock lines are left alone. Returns how many were kept.
  const draftable = b => b.drill !== false && !/\{\w+\}/.test((b.opener || "") + (b.body || ""));
  function applyDrafts(pack, drafts) {
    let n = 0;
    const str = v => typeof v === "string" ? v.trim() : "";
    for (const b of pack.content.bits) {
      const d = (drafts || {})[b.id]; if (!d || !draftable(b) || !str(d.opener)) continue;
      const old = Object.assign({}, b);
      Object.assign(b, { opener: str(d.opener), body: str(d.body), proof: (Array.isArray(d.proof) ? d.proof : []).filter(id => (pack.stories || {})[id]) });
      if (str(d.truth)) b.truth = str(d.truth); else delete b.truth;
      if (merge(pack).error) { for (const k of Object.keys(b)) delete b[k]; Object.assign(b, old); } else { n++; delete b.starter; }
    }
    return n;
  }
  // "38 stories and 2 jobs"
  const count = (o, one, many) => { const n = Object.keys(o || {}).length; return `${n} ${n === 1 ? one : many}`; };
  const packCounts = p => `${count(p.stories, "story", "stories")} and ${count(p.postings, "job", "jobs")}`;

  // On calls, Auto: the default audio output's name says headphones or not. No name (no mic permission yet) means speakers.
  const isHeadphones = label => /headphone|headset|airpods|buds|earphone|earbud|bluetooth/i.test(label || "");

  return { library, fit, exits, isHeadphones, freshPack, draftable, applyDrafts, packCounts, esc, NUMR, mark, plain, anchors, NUM, words, norm, hitAnchor, coverage, compileBanned, grade, bagOf, isFollowup, route, rank, tracker, summary, review, OPENER_MAX, openerWords, saidAfter, storyNumbers, merge, SHEET, packToSheet, sheetToPack };
})();
if (typeof module !== "undefined") module.exports = Core;
