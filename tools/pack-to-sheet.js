// Turns a pack file into one CSV per Sheet tab, ready for File, Import in Google Sheets.
// Run: node tools/pack-to-sheet.js my-pack.json out-folder     (no pack: a blank template, headers only)
const fs = require("fs"), path = require("path"), Core = require("../src/core.js");
const [file, out = "sheet-csv"] = process.argv.slice(2);
const tabs = file ? Core.packToSheet(JSON.parse(fs.readFileSync(file, "utf8"))) : Object.fromEntries(Object.entries(Core.SHEET).map(([t, h]) => [t, [h]]));
const csv = rows => rows.map(r => r.map(c => /[",\n\r]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c).join(",")).join("\r\n") + "\r\n";
fs.mkdirSync(out, { recursive: true });
for (const [t, rows] of Object.entries(tabs)) fs.writeFileSync(path.join(out, t + ".csv"), csv(rows));
console.log(`Wrote ${Object.keys(tabs).length} tabs to ${out}: ${Object.keys(tabs).join(", ")}`);
