// Run: node tests/core.test.js. One assert per behaviour the app depends on.
const assert = require("node:assert/strict");
const C = require("../src/core.js");
const banned = C.compileBanned([{ re: "\\bsorry\\b", label: "sorry" }, { re: "\\b(i'?m|i am) not (currently |at the moment )?(leading|managing|running)\\b", label: "I'm not leading..." }]);
const cfg = { banned, exitKey: "short version" };
const bit = { id: "team", title: "Leading a team", asks: ["Have you led a team like this?", "Who reports to you now?"], keys: ["direct reports", "led a team", "people manager"], opener: "Yes. At Brightline I led *four CSMs, two of them promoted*.", body: "Took renewals from about 88% to over 104%.", exit: "x", max: 45 };
let n = 0; const t = (name, f) => { f(); n++; };

t("anchors: phrases and numbers in order", () => assert.deepEqual(C.anchors(bit), ["four CSMs, two of them promoted", "88% to over 104%"]));
t("anchors: ranges and units", () => assert.deepEqual(C.anchors({ opener: "cut churn from 20% to 12.5% for a $570M business, 4.6x", body: "" }), ["20% to 12.5%", "$570M", "4.6x"]));
t("mark: escapes html, bolds numbers, highlights phrases", () => assert.equal(C.mark("*a <b>* 3%"), '<mark>a &lt;b&gt;</mark> <b class="num">3%</b>'));

t("grade: clean pass", () => assert.equal(C.grade(bit, "Yes. At Brightline I led four CSMs. That is the short version. I can go deeper.", 30, cfg).pass, true));
t("grade: number word counts", () => assert.equal(C.grade(bit, "Four CSMs at Brightline. short version", 10, cfg).checks[0].ok, true));
t("grade: no number up front fails", () => assert.equal(C.grade(bit, "Well I led a team at Brightline with reports and it went fine, short version", 10, cfg).checks[0].ok, false));
t("grade: over time fails", () => assert.equal(C.grade(bit, "4 CSMs short version", 46, cfg).checks[1].ok, false));
t("grade: banned phrase fails and is named", () => { const g = C.grade(bit, "4 CSMs. I'm not currently leading anyone. short version", 10, cfg); assert.equal(g.checks[2].ok, false); assert.deepEqual(g.hits, ["I'm not leading..."]); });
t("grade: missing exit line fails", () => assert.equal(C.grade(bit, "4 CSMs and that is all", 10, cfg).checks[3].ok, false));
t("grade: num false skips the number check", () => assert.equal(C.grade({ id: "followup", exit: "", num: false, max: 75 }, "I hire well and then I trust people.", 20, cfg).pass, true));
t("grade: comp wants one number then stop", () => { const comp = { id: "comp", exit: "", max: 12 }; assert.equal(C.grade(comp, "I'm targeting 225K base.", 5, cfg).pass, true); assert.equal(C.grade(comp, "225K base, or 200K with equity", 5, cfg).pass, false); });

const bits = [bit, { id: "intro", title: "Tell me about yourself", asks: ["Tell me about yourself.", "Walk me through your background."], keys: ["about yourself", "your background"] }, { id: "churn", title: "Churn and retention", asks: ["How would you approach churn?"], keys: ["churn", "retention", "nrr"] }];
t("route: loose phrasing lands", () => assert.equal(C.route("so tell me a bit about yourself", bits).id, "intro"));
t("route: key phrase wins", () => assert.equal(C.route("you don't have any direct reports right now do you", bits).id, "team"));
t("route: churn", () => assert.equal(C.route("how do you think about churn and retention", bits).id, "churn"));
t("route: long answers are not questions", () => assert.equal(C.route("yes at brightline I led four customer success managers and when our head of success left I ran the renewals desk too and took net retention from about eighty eight percent to over one hundred and four", bits), null));
t("route: unrelated short phrase routes nowhere", () => assert.equal(C.route("thanks for your time today", bits), null));
t("route: a tie routes nowhere", () => assert.equal(C.route("team reports walk through", bits), null));
t("rank: best first, runners-up after", () => assert.deepEqual(C.rank("you don't have any direct reports, tell me about yourself", bits).map(b => b.id).slice(0, 2), ["team", "intro"]));
t("followup: detected, short only", () => { const f = ["tell me more", "how did you"]; assert.equal(C.isFollowup("can you tell me more about that", f), true); assert.equal(C.isFollowup("tell me more about the health score and how did you build it and what did the CS team think and did it work at all honestly", f), false); });

t("hitAnchor: number by digits", () => assert.equal(C.hitAnchor("20% to 12.5%", "we cut churn from 20 percent to 12.5 percent"), true));
t("hitAnchor: phrase strict", () => { assert.equal(C.hitAnchor("health score", "the health score did it"), true); assert.equal(C.hitAnchor("one customer record, one ARR number", "one record one number", true), false); });
t("hitAnchor: spoken and written numbers match", () => { assert.equal(C.hitAnchor("from scratch in ten months", "I built sales ops from scratch in 10 months"), true); assert.equal(C.hitAnchor("four CSMs", "I led 4 CSMs"), true); });
t("hitAnchor: phrase loose", () => assert.equal(C.hitAnchor("one customer record, one ARR number", "one customer record and one arr figure", false), true));

t("summary: counts answers, long ones, no-number ones, banned", () => {
  const s = C.summary([{ text: "short reply", secs: 3, at: 0 }, { text: "sorry this is a long answer with many words in it and no number at all anywhere in the first fifteen words right", secs: 50, at: 1 }], banned);
  assert.equal(s.n, 1); assert.equal(s.long.length, 1); assert.equal(s.noNum.length, 1); assert.equal(s.hits[0].label, "sorry");
});
t("summary: nothing said", () => assert.equal(C.summary([], banned), null));
t("saidAfter: text between cards", () => { const feed = [{ at: 10 }, { at: 50 }]; const turns = [{ at: 12, text: "a" }, { at: 30, text: "b" }, { at: 60, text: "c" }]; assert.equal(C.saidAfter(feed, 0, turns), "a b"); assert.equal(C.saidAfter(feed, 1, turns), "c"); });

// The pack rules (formerly build.py): the sample passes, and each rule refuses what breaks it.
const sample = require("../sample/pack.json");
const broken = f => { const p = JSON.parse(JSON.stringify(sample)); f(p); return C.merge(p).error || ""; };
t("merge: the sample pack is valid", () => { const r = C.merge(sample); assert.equal(r.error, undefined); assert.ok(r.data.postings[0].bits.length > 10); });
t("merge: fills why-us and comp from the posting", () => { const b = C.merge(sample).data.postings[0].bits; assert.match(b.find(x => x.id === "comp").opener, /\$165K/); assert.doesNotMatch(b.find(x => x.id === "whyus").opener, /\{/); });
t("merge: an opener with no number is refused", () => assert.match(broken(p => { p.content.bits[0].opener = "I like customers."; }), /needs a number/));
t("merge: a story number not in its record is refused", () => assert.match(broken(p => { p.stories.CS01.say += " It saved 77 hours."; }), /77/));
t("merge: a story with no record skips the number check", () => assert.equal(broken(p => { p.stories.X1 = { title: "New", say: "Cut costs 40%." }; }), ""));
t("merge: a proof ID with no story is refused", () => assert.match(broken(p => { p.content.bits[0].proof.push("NOPE"); }), /NOPE/));
t("merge: three questions per interview", () => assert.match(broken(p => { p.postings.lumen.questions.pop(); }), /three questions/));
t("merge: an override on a missing bit is refused", () => assert.match(broken(p => { p.postings.lumen.overrides.ghost = { title: "x" }; }), /ghost/));
t("merge: a story's say defaults to its Result", () => { const p = JSON.parse(JSON.stringify(sample)); p.stories.X1 = { title: "New", Result: "Cut churn 5%." }; assert.equal(C.merge(p).data.stories.X1.say, "Cut churn 5%."); });

// Google Sheet <-> pack. A sheet is {tab: [[header], [row]]}, as the Sheets API returns it.
const sheet = (f = () => {}) => { const s = JSON.parse(JSON.stringify(C.packToSheet(sample))); f(s); return C.sheetToPack(s); };
const row = (s, tab, id) => s[tab].find(r => r[C.SHEET[tab].indexOf("id")] === id);
const same = p => assert.deepEqual(C.merge(p).data, C.merge(sample).data);
t("sheet: the sample round-trips to the same app data", () => same(sheet().pack));
t("sheet: header order doesn't matter, and blank rows are skipped", () => same(sheet(s => { s.Groups = s.Groups.map(r => r.slice().reverse()); s.Stories.splice(2, 0, [], ["", " "]); }).pack));
t("sheet: a missing tab is named", () => assert.match(sheet(s => { delete s.Stories; }).error, /tab named Stories/));
t("sheet: a missing column is named", () => assert.match(sheet(s => { s.Postings[0] = s.Postings[0].map(h => h === "kill" ? "kil" : h); }).error, /Postings.*"kill"/));
t("sheet: a broken rule names the Answers row", () => assert.match(sheet(s => { row(s, "Answers", "team")[C.SHEET.Answers.indexOf("opener")] = "I like customers."; }).error, /^Answers, row 3: .*needs a number/));
t("sheet: a story number not in its record names the Stories row", () => assert.match(sheet(s => { row(s, "Stories", "CS01")[C.SHEET.Stories.indexOf("say")] += " It saved 77 hours."; }).error, /^Stories, row 2: .*77/));
t("sheet: an unknown posting is named", () => assert.match(sheet(s => { s.Rapport[1][0] = "ghost"; }).error, /^Rapport, row 2: posting ghost/));
t("sheet: three questions per interview names the Postings row", () => assert.match(sheet(s => { s.Postings[1][C.SHEET.Postings.indexOf("question 3")] = ""; }).error, /^Postings, row 2: .*three questions/));
t("sheet: a posting row with a shared id overrides only its filled cells", () => { const p = sheet(s => { const r = C.SHEET.Answers.map(() => ""); r[0] = "lumen"; r[1] = "intro"; r[C.SHEET.Answers.indexOf("real")] = "Changed?"; s.Answers.push(r); }).pack; assert.deepEqual(p.postings.lumen.overrides.intro, { real: "Changed?" }); });

// A new person's first pack: sample base answers, their stories, their job.
const myJob = Object.assign(JSON.parse(JSON.stringify(sample.postings.lumen)), { id: "acme", extra: [], overrides: {}, rapport: [] });
t("freshPack: passes the rules, drops proof to sample stories, keeps the person's own", () => {
  const p = C.freshPack(sample, { S01: { title: "Mine", Result: "Cut churn 5%." } }, myJob);
  assert.equal(C.merge(p).error, undefined); assert.ok(p.starter);
  assert.ok(p.content.bits.every(b => (b.proof || []).every(id => id === "S01")));
  assert.deepEqual(Object.keys(p.postings), ["acme"]); assert.equal(sample.content.bits.some(b => (b.proof || []).length), true);
});
t("applyDrafts: keeps a draft that passes, drops one that breaks a rule, leaves why-us alone", () => {
  const p = C.freshPack(sample, { S01: { title: "Mine", Result: "Cut churn 5%." } }, myJob), was = JSON.parse(JSON.stringify(p.content.bits));
  const bit = id => p.content.bits.find(b => b.id === id), old = id => was.find(b => b.id === id);
  const n = C.applyDrafts(p, { intro: { opener: "I cut churn 5% at Acme.", body: "Mine.", proof: ["S01", "GHOST"] }, team: { opener: "I like people." }, whyus: { opener: "Nope 5." }, exit: { opener: "Bye 5." }, _model: "x" });
  assert.equal(n, 1); assert.equal(C.merge(p).error, undefined);
  assert.equal(bit("intro").opener, "I cut churn 5% at Acme."); assert.deepEqual(bit("intro").proof, ["S01"]);
  for (const id of ["team", "whyus", "exit"]) assert.deepEqual(bit(id), old(id));
});
t("packCounts: plural words", () => { assert.equal(C.packCounts(sample), "4 stories and 1 job"); assert.equal(C.packCounts({ stories: { a: 1 }, postings: { a: 1, b: 1 } }), "1 story and 2 jobs"); });

t("isHeadphones: headset names yes, speakers and blank no", () => { for (const l of ["Default - Headphones (Realtek)", "AirPods Pro", "Jabra Evolve Headset", "Galaxy Buds2", "Bluetooth Audio"]) assert.equal(C.isHeadphones(l), true, l); for (const l of ["Speakers (Realtek Audio)", "", undefined, "MacBook Pro Speakers"]) assert.equal(C.isHeadphones(l), false, String(l)); });

t("grade: any of the exit lines ends an answer cleanly, a trail-off doesn't", () => { const g = x => C.grade({ id: "x" }, "I cut churn 5 points. " + x, 20, { banned: [], exitKey: "short version" }).checks.find(c => /exit/.test(c.label)).ok;
  for (const x of C.exits("That's the short version.")) assert.equal(g(x), true, x); assert.equal(g("And overall it's a critical part of my role."), false); });

// Live's card logic. The made-up call in sample/call.txt is the wider check: node tools/replay.js sample/pack.json sample/call.txt
const trk = () => C.tracker(C.merge(sample).data.postings[0].bits.filter(b => b.drill !== false), { company: "Lumen Health" });
const cue = r => r && !r.again ? r.bit.id + ":" + r.kind : null;
t("tracker: a question at the end of a long turn brings its card", () => { assert.equal(cue(trk().their("We sell to hospital systems and the sales cycle is long and once they sign it takes forever to get them live, and half the accounts that leave us never really got going. So how do you think about onboarding?")), "onboarding:question"); });
t("tracker: talk with no question and no need brings nothing", () => { const k = trk(); for (const s of ["We have about a thousand people, and the range of customers is wide.", "The board looks at retention every quarter.", "Our decisions are based on the numbers."]) assert.equal(k.their(s), null, s); });
t("tracker: words every question shares don't pick an answer, and 'tools you've used' means the stack", () => { const bits = [{ id: "forecast", title: "Forecast", asks: ["Which forecasting tools have you used?"], keys: ["forecast"] }, { id: "team", title: "Team", asks: ["Have you led a team?"], keys: ["direct reports"] }], q = "Tell me about some of the tools that you've used.";
  assert.equal(C.tracker(bits).their(q), null); assert.equal(cue(C.tracker([...bits, { id: "crm", title: "CRM", asks: ["How deep is your Salesforce experience?"], keys: ["salesforce"] }]).their(q)), "crm:question"); });
t("tracker: a question that names a tool leads with the story about it", () => {
  const stories = { A1: { title: "HubSpot as the source of truth", say: "At Acme I made HubSpot the source of truth: fields went from 27% to 99%." }, A2: { title: "Deal desk", say: "At Acme I built deal desk in Salesforce and cut late deals to 0%." }, A3: { title: "Coaching", say: "I rolled out Gong for coaching." } };
  const bits = [{ id: "crm", title: "CRM", asks: ["How deep is your CRM experience?"], keys: ["crm", "salesforce", "hubspot"], opener: "Salesforce admin for 4 years.", proof: ["A2", "A1"] }, { id: "team", title: "Team", asks: ["Have you led a team?"], keys: ["direct reports"], opener: "Yes, 3 reports.", proof: [] }];
  assert.deepEqual(Object.keys(C.library(stories).hubspot), ["A1"]); assert.equal(C.library({ ...stories, A4: { title: "Plans", say: "At Acme I wrote the Value Creation Plan. The plan held." } }).acme, undefined); assert.equal(C.library({ A4: { title: "Plans", say: "I wrote the Value Creation Plan. The plan held." } }).plan, undefined);
  const k = C.tracker(bits, { stories }); let r = k.their("Tell me about your Salesforce experience."); assert.equal(r.bit.id, "crm"); assert.equal(r.story, undefined);
  r = k.their("Tell me about your hub spot experience."); assert.equal(r.bit.id, "crm"); assert.equal(r.story, "A1"); assert.ok(!r.again);
  assert.equal(k.their("And how deep is your HubSpot experience?").again, true); });
t("fit: a posting's tools against the stories", () => {
  const stories = { A1: { title: "HubSpot as the source of truth", say: "I made HubSpot the source of truth." }, A2: { title: "Coaching", say: "I rolled out Gong for coaching." } };
  const f = C.fit("About Acme\nYou will own HubSpot and Sigma dashboards.\n● Own Regional Enablement\n- Build reports in Sigma\n- Coach reps with Gong", stories, "Acme");
  assert.deepEqual(f.have.map(h => h.name + ":" + h.ids[0]), ["HubSpot:A1", "Gong:A2"]); assert.deepEqual(f.gap, ["Sigma"]); });
t("round: a job's round and its people survive the Sheet round trip", () => {
  const p = JSON.parse(JSON.stringify(require("../sample/pack.json"))), id = Object.keys(p.postings)[0];
  p.postings[id].round = "manager"; p.postings[id].rapport = [{ who: "Sam", fact: "Ran support", use: "", src: "LinkedIn profile", round: "manager" }];
  const back = C.sheetToPack(C.packToSheet(p)), P = (back.pack || back).postings[id];
  assert.equal(P.round, "manager"); assert.equal(P.rapport[0].round, "manager"); assert.equal(C.merge(p).data.postings.find(x => x.id === id).round, "manager"); });
t("applyDrafts: a drafted answer stops being a starter", () => {
  const p = JSON.parse(JSON.stringify(require("../sample/pack.json"))), b = p.content.bits.find(C.draftable), sid = Object.keys(p.stories)[0]; b.starter = true;
  assert.equal(C.applyDrafts(p, { [b.id]: { opener: "I cut it from *31 days to 9*.", body: "It held.", proof: [sid] } }), 1); assert.equal(b.starter, undefined); });
t("tracker: an everyday word from a company name doesn't pull in a story", () => {
  const stories = { A1: { title: "Turnaround", say: "I ran finance at Vesta Homes and used NetSuite." } };
  const bits = [{ id: "leave", title: "Why leave", asks: ["Why are you leaving?"], keys: ["leaving", "remote"], opener: "I finished the job in 2 years.", proof: [] }];
  const k = C.tracker(bits, { stories }); assert.equal(k.their("Why are you leaving, do you want to work from home?").story, undefined);
  const k2 = C.tracker(bits, { stories }); assert.equal(k2.their("Why are you leaving, was it NetSuite?").story, "A1"); });
t("tracker: a question no answer fits still brings up the story about the tool it names", () => {
  const stories = { A1: { title: "Deal desk", say: "I built deal desk in Salesforce and cut late deals to 0%." } };
  const bits = [{ id: "team", title: "Team", asks: ["Have you led a team?"], keys: ["direct reports"], opener: "Yes, 3 reports.", proof: [] }];
  const r = C.tracker(bits, { stories }).their("Tell me about your Salesforce experience."); assert.equal(r.bit, null); assert.equal(r.story, "A1"); });
t("tracker: whole words only", () => { assert.equal(trk().their("Can you tell me how your work was based in the regions?"), null); });
t("tracker: an answer comes up once", () => { const k = trk(); assert.equal(cue(k.their("Why are you leaving Brightline?")), "leave:question"); const again = k.their("So why are you looking?"); assert.equal(again.again, true); assert.equal(cue(again), null); });
t("tracker: a need they describe brings a topic card", () => { assert.equal(cue(trk().their("This team is nine people with two team leads. I need somebody who has managed people through a rough stretch.", 1e6)), "team:topic"); });
t("tracker: nothing comes up while they answer your questions, until they ask you one", () => { const k = trk(); k.their("What questions do you have for me?"); k.mine("Is there a budget for tooling this year?");
  assert.equal(k.their("I need somebody who has managed people and run a team, a real people manager.", 1e6), null); assert.equal(cue(k.their("What are you looking for in terms of salary?", 2e6)), "comp:question"); });
t("tracker: a question cut across two chunks still lands", () => { const k = trk(); assert.equal(k.their("Okay. Good to know. So why are you"), null); assert.equal(cue(k.their("leaving Brightline? Just curious.")), "leave:question"); });
t("tracker: the company's name as a speech model hears it lands on why us", () => { assert.equal(cue(C.tracker([{ id: "whyus", title: "Why us", asks: ["Why this company?"], keys: ["why us"] }, { id: "comp", title: "Salary", asks: ["What are your salary requirements?"], keys: ["salary"] }], { company: "Brightline" }).their("I wanted to verify you used bright line before.")), "whyus:question"); });
t("tracker: a two-word why question lands on why us", () => { for (const q of ["Why Lumen Health?", "So, why Lumen?", "Why us?", "And why this role?"]) assert.equal(cue(trk().their(q)), "whyus:question", q);
  for (const q of ["Why not.", "Why is that?", "Why did the number move so much last year?"]) assert.equal(trk().their(q), null, q); });
t("tracker: how a hiring manager words the resume walk", () => { for (const [q, id] of [["Why'd you leave the ticket office and head to Northwind?", "leave"], ["What was driving your desire to move over to Northwind?", "leave"],
  ["What's got you interested or excited about the role?", "whyus"], ["Let's kind of start through your resume and your career.", "intro"]]) assert.equal(cue(trk().their(q)), id + ":question", q); });
t("review: a card with no answer or a missed key phrase goes to Drill, a clean one doesn't", () => { const b = id => ({ id, opener: "I cut churn to *8%*.", body: "" }), feed = [{ at: 0, bit: b("a") }, { at: 10, bit: b("b") }, { at: 20, bit: b("c") }, { at: 30, bit: null, story: "S1" }];
  const r = C.review(feed, [{ at: 1, text: "I cut churn to 8% last year" }, { at: 11, text: "we did a lot of things" }], i => i.bit || { opener: "" });
  assert.deepEqual(r, [{ id: "b", miss: ["8%"], none: false }, { id: "c", miss: [], none: true }]); });
t("review: a strong opener with half the rest isn't a miss", () => { const bit = { id: "a", opener: "I cut churn to *8%*.", body: "*Three inputs*, one *owner*, a *60-day alert*." }, at = text => C.review([{ at: 0, bit }], [{ at: 1, text }], i => i.bit);
  assert.deepEqual(at("I cut churn to 8% with three inputs and one owner"), []); assert.deepEqual(at("three inputs, one owner, a 60-day alert").map(r => r.miss), [["8%"]]); assert.deepEqual(at("I cut churn to 8%").map(r => r.miss), [["Three inputs", "owner"]]); });
t("sample: every opener is 15 words or fewer", () => { for (const b of C.merge(sample).data.postings[0].bits.filter(b => b.drill !== false)) assert.ok(C.openerWords(b) <= C.OPENER_MAX, b.id); });
t("sheet: a Sheet made before rounds, with no round column, still loads", () => { const tabs = C.packToSheet(sample); for (const n of ["Postings", "Rapport"]) tabs[n] = tabs[n].map(r => r.slice(0, -1)); const r = C.sheetToPack(tabs); assert.equal(r.error, undefined); assert.ok(Object.keys(r.pack.postings).length); });
t("tracker: a need deep in a long pitch brings no card, the question after it does", () => { const k = trk(), filler = "We have about a thousand people around the world and the product line keeps growing every single year. ";
  for (let i = 0; i < 12; i++) assert.equal(k.their(filler, i * 8000), null);
  assert.equal(k.their("I need somebody who has managed people and run a team, a real people manager.", 2e5), null);
  assert.equal(cue(k.their("So how do you think about onboarding?", 3e5)), "onboarding:question"); });

console.log(`core tests: ${n} passed`);
