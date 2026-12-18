// Replays a call transcript through Live's card logic and scores it against the cards marked in the file.
//   node tools/replay.js <pack.json | bits.json> <transcript.txt> [old] [company]
// Transcript lines: "T: what they said", "M: what you said", "= answer id" (the card that should come up in the lines since the last "=").
// A card comes back when its question is asked again and another card is on screen, as in Live.
// "old" replays the logic Live had before the tracker, for a baseline. Keep real transcripts out of the repo.
const fs = require("fs"), Core = require("../src/core.js");
const [packFile, callFile, ...rest] = process.argv.slice(2);
if (!packFile || !callFile) { console.error("usage: node tools/replay.js <pack.json | bits.json> <transcript.txt> [old] [company]"); process.exit(2); }
const old = rest.includes("old"), j = JSON.parse(fs.readFileSync(packFile, "utf8"));
const posting = Array.isArray(j) ? null : Core.merge(j).data.postings[0];
const bits = (posting ? posting.bits : j).filter(b => b.drill !== false);
const company = rest.find(x => x !== "old") || (posting && posting.company) || "";

// Hear the call sends what they say in pieces of at most 12 seconds, about 30 words.
function pieces(text) {
  const out = []; let cur = [];
  for (const s of text.match(/[^.?!]+[.?!]*/g) || []) {
    const w = s.trim().split(/\s+/);
    if (cur.length && cur.length + w.length > 30) { out.push(cur.join(" ")); cur = []; }
    cur.push(...w); while (cur.length > 30) out.push(cur.splice(0, 30).join(" "));
  }
  if (cur.length) out.push(cur.join(" ")); return out;
}
let cue = null;
const engine = old
  ? { their(t) { const b = Core.route(t, bits); if (!b || (cue && cue.id === b.id)) return null; cue = b; return { bit: b, kind: "match" }; }, mine() {} }
  : Core.tracker(bits, { company, stories: posting ? Core.merge(j).data.stories : null });

let at = 0, cur = null, got = [], right = 0, wrong = 0, missed = 0;
const say = (mark, id, why) => console.log(`${mark} ${id.padEnd(10)} ${why}`);
const settle = want => {
  for (const g of got) if (g.id === want) { right++; say("ok   ", g.id, g.on); } else { wrong++; say("FALSE", g.id, g.on); }
  if (want && !got.some(g => g.id === want)) { missed++; say("MISS ", want, ""); }
  got = [];
};
for (const line of fs.readFileSync(callFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([TM=]):?\s*(.*)$/); if (!m) continue;
  if (m[1] === "=") settle(m[2].trim());
  else if (m[1] === "M") { engine.mine(m[2]); at += m[2].split(/\s+/).length * 400; }
  else for (const p of pieces(m[2])) { const c = engine.their(p, at); at += p.split(/\s+/).length * 400; if (c && (!c.again || c.bit.id !== cur)) { cur = c.bit ? c.bit.id : "story:" + c.story; got.push({ id: cur, on: `${c.story ? "story " + c.story + ", " : ""}${c.again ? "asked again" : c.kind}: "${p.slice(-70)}"` }); } }
}
settle("");
console.log(`\n${old ? "old logic" : "tracker"}: ${right} right, ${wrong} false, ${missed} missed`);
