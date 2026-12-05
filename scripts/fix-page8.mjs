import fs from "fs";
const Q = String.fromCharCode(34), C = String.fromCharCode(44), COL = String.fromCharCode(58);
let raw = fs.readFileSync("raw/p8_combined.txt", "utf8");

function parseOrNull(s) { try { return JSON.parse(s); } catch (e) { return null; } }

for (let attempt = 0; attempt < 500; attempt++) {
  const parsed = parseOrNull(raw);
  if (parsed) {
    const all = parsed.batches || [];
    const seen = new Set(); const out = [];
    for (const b of all) { if (!seen.has(b.id)) { seen.add(b.id); out.push(b); } }
    fs.writeFileSync("raw/page8.json", JSON.stringify(out, null, 1));
    console.log("OK after", attempt, "iterations. raw:", all.length, "unique:", out.length);
    const ids = new Set(out.map(b => b.id));
    let overlap = 0; const overlapList = [];
    for (let p = 1; p <= 7; p++) {
      const prev = JSON.parse(fs.readFileSync("raw/page" + p + ".json", "utf8"));
      for (const b of prev) if (ids.has(b.id)) { overlap++; overlapList.push(b.id); }
    }
    console.log("overlap with pages 1-7:", overlap, overlapList.slice(0, 5));
    console.log("first:", out[0].name, out[0].id);
    console.log("last:", out[out.length - 1].name, out[out.length - 1].id);
    break;
  }
  let pos = -1;
  try { JSON.parse(raw); } catch (e) {
    const m = e.message.match(/position (\d+)/);
    pos = m ? parseInt(m[1]) : -1;
  }
  if (pos < 0) { console.error("no position found"); process.exit(1); }
  const ctx = raw.slice(Math.max(0, pos - 60), pos + 60);
  console.log("attempt", attempt, "pos", pos, "ctx:", JSON.stringify(ctx));

  let changed = false;

  // Strategy: look at a window around pos and try targeted fixes ONLY at that location
  const window = raw.slice(Math.max(0, pos - 80), pos + 80);
  
  // Fix 1: stray comma  ","","  ->  ","
  {
    const pat = Q + C + Q + C + Q;
    const idx = window.indexOf(pat);
    if (idx >= 0) {
      const absIdx = Math.max(0, pos - 80) + idx;
      raw = raw.slice(0, absIdx) + Q + C + Q + raw.slice(absIdx + pat.length);
      console.log("  applied: stray comma at", absIdx);
      changed = true;
    }
  }
  
  if (!changed) {
    // Fix 2: stray colon in exam  :"":""  -> :""
    const pat = COL + Q + COL + Q + Q;
    const idx = window.indexOf(pat);
    if (idx >= 0) {
      const absIdx = Math.max(0, pos - 80) + idx;
      raw = raw.slice(0, absIdx) + COL + Q + Q + raw.slice(absIdx + pat.length);
      console.log("  applied: stray colon at", absIdx);
      changed = true;
    }
  }
  
  if (!changed) {
    // Fix 3: dup quote after comma  ","",  ->  ","
    const pat = Q + C + Q + Q;
    const idx = window.indexOf(pat);
    if (idx >= 0) {
      const absIdx = Math.max(0, pos - 80) + idx;
      raw = raw.slice(0, absIdx) + Q + C + Q + raw.slice(absIdx + pat.length);
      console.log("  applied: dup quote after comma at", absIdx);
      changed = true;
    }
  }
  
  if (!changed) {
    // Fix 4: dup quote after colon before value  :""X  -> :"X
    const re = /:""([^",\}\]])/;
    const m = window.match(re);
    if (m) {
      const idx = window.indexOf(m[0]);
      const absIdx = Math.max(0, pos - 80) + idx;
      raw = raw.slice(0, absIdx) + ':"' + m[1] + raw.slice(absIdx + m[0].length);
      console.log("  applied: dup quote after colon at", absIdx);
      changed = true;
    }
  }
  
  if (!changed) {
    // Fix 5: missing closing quote before comma  X,Y where X ends a URL/text string
    // Match: letter/dot/slash followed by , followed by quote+letter (key start)
    // Excludes digits so numbers like 1999,"key" are not touched
    const re = /([a-zA-Z\.\/]),(\"[a-z])/;
    const m = window.match(re);
    if (m) {
      const idx = window.indexOf(m[0]);
      const absIdx = Math.max(0, pos - 80) + idx;
      // Insert quote before comma: X," -> X",
      raw = raw.slice(0, absIdx + m[1].length) + '",' + raw.slice(absIdx + m[1].length + 1);
      console.log("  applied: missing closing quote before comma at", absIdx);
      changed = true;
    }
  }
  
  if (!changed) {
    console.error("no candidate fix applied at attempt", attempt);
    const codes = [...raw.slice(Math.max(0, pos - 30), pos + 30)].map(c => c.charCodeAt(0)).join(",");
    console.error("codes around pos:", codes);
    process.exit(1);
  }
}
