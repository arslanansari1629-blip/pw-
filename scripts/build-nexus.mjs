// One-off generator: reads raw/page*.json (fetched from the pw.live public
// "All Batches" listing API, get-Batches.json?page=N&limit=500), dedupes by id,
// maps fields to the NexusBatch shape used by the React app, and writes
// chunked TS data modules behind a barrel (src/data/nexusBatches.ts).
//
// With 14,719 records a single TS file would be ~5MB+, which risks build/bundle
// issues. Instead we emit src/data/nexusBatchesChunk000.ts, ...Chunk029.ts
// (500 records each) and a barrel src/data/nexusBatches.ts that imports them.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const CHUNK_SIZE = 500;

const files = readdirSync(join(root, "raw"))
  .filter((f) => /^page\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

const seen = new Map();
let total = 0;
for (const f of files) {
  const data = JSON.parse(readFileSync(join(root, "raw", f), "utf8"));
  const batches = Array.isArray(data) ? data : (data.batches || []);
  for (const b of batches) {
    total++;
    if (!seen.has(b.id)) seen.set(b.id, b);
  }
}

const batches = [...seen.values()];

// Derived display fields (mirror the source site's card UI):
// - price: "Free" (source shows everything as free/100% off on the listing)
// - mrp: struck-through original = Math.round(amount * 1.4)
// - status: Ongoing when end date is still ahead, else Completed
const TODAY = new Date("2026-12-04T00:00:00Z");

function parseDate(s) {
  // e.g. "01 Jul 2028"
  const m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (!m) return null;
  const months = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  const mon = months[m[2].toLowerCase().slice(0, 3)];
  if (mon === undefined) return null;
  return new Date(Date.UTC(Number(m[3]), mon, Number(m[1])));
}

const mapped = batches.map((b) => {
  const mrpNum = Math.round((Number(b.amount) || 0) * 1.4);
  const end = parseDate(b.end_date);
  const ongoing = end ? end.getTime() >= TODAY.getTime() : true;
  const price = (Number(b.amount) || 0) === 0 ? "Free" : "Free";
  const mrp = mrpNum > 0 ? `₹${mrpNum}` : "";
  const discount = mrpNum > 0 ? "100% OFF" : "";
  return {
    id: b.id,
    title: b.name,
    exam: b.exam || "Academic & Competitive",
    language: b.language || "English",
    status: ongoing ? "Ongoing" : "Completed",
    startedOn: b.start_date,
    price,
    mrp,
    discount,
    image: b.photo || "",
    byName: b.byName || "",
    isOffline: Boolean(b.isOffline),
    endDate: b.end_date,
    slug: b.slug,
  };
});

const dataDir = join(root, "src", "data");
mkdirSync(dataDir, { recursive: true });

// --- Write chunk modules ---
const chunkCount = Math.ceil(mapped.length / CHUNK_SIZE);
const importLines = [];
for (let i = 0; i < chunkCount; i++) {
  const start = i * CHUNK_SIZE;
  const slice = mapped.slice(start, start + CHUNK_SIZE);
  const body = slice
    .map(
      (b) =>
        `  {\n    id: ${JSON.stringify(b.id)},\n    title: ${JSON.stringify(b.title)},\n    exam: ${JSON.stringify(b.exam)},\n    language: ${JSON.stringify(b.language)},\n    status: ${JSON.stringify(b.status)},\n    startedOn: ${JSON.stringify(b.startedOn)},\n    price: ${JSON.stringify(b.price)},\n    mrp: ${JSON.stringify(b.mrp)},\n    discount: ${JSON.stringify(b.discount)},\n    image: ${JSON.stringify(b.image)},\n    byName: ${JSON.stringify(b.byName)},\n    isOffline: ${b.isOffline},\n    endDate: ${JSON.stringify(b.endDate)},\n    slug: ${JSON.stringify(b.slug)},\n  },`
    )
    .join("\n");
  const fname = `nexusBatchesChunk${String(i).padStart(3, "0")}.ts`;
  writeFileSync(
    join(dataDir, fname),
    `export const nexusBatchesChunk${i} = [\n${body}\n];\n`,
    "utf8"
  );
  importLines.push(`import { nexusBatchesChunk${i} } from "./nexusBatchesChunk${String(i).padStart(3, "0")}";`);
}

// --- Remove stale chunk files from previous runs (higher indices) ---
const existing = readdirSync(dataDir).filter((f) => /^nexusBatchesChunk\d+\.ts$/.test(f));
for (const f of existing) {
  const n = parseInt(f.match(/(\d+)/)[1]);
  if (n >= chunkCount) unlinkSync(join(dataDir, f));
}

// --- Write barrel ---
const header = `// ---------------------------------------------------------------------------
// Real batch catalog imported from https://pw.live/ — its public "All Batches"
// listing API (/api/public/catalog/get-Batches.json, pages 1-30, 500 records
// per page, fetched 2026-12-04). This is FACTUAL listing metadata only:
// course titles, ids, exam, language, price, dates, banner URLs.
//
// It does NOT include any copyrighted lecture/video/note content. The batch
// detail, subject and lecture pages are generated as SAMPLE content in
// \`catalog.ts\` (getBatch) so the UI is functional without redistributing
// the source's paid material. Point getBatch() at your own rights-cleared
// data to replace it.
//
// Note: the source catalog holds 14,719 batches; this file carries all of them
// across ${chunkCount} chunked data modules. Prices are shown "Free / 100% OFF"
// to match the source site; \`mrp\` is the source's struck-through original
// (amount x 1.4).
// ---------------------------------------------------------------------------

export interface NexusBatch {
  id: string; // real batch_id from the source site
  title: string;
  exam: string; // JEE | NEET | NDA | Academic & Competitive
  language: string;
  status: string; // Ongoing | Completed
  startedOn: string; // "13 Apr 2026"
  price: string; // "Free"
  mrp: string; // original price, e.g. "₹3359"
  discount: string; // "100% OFF"
  image: string; // banner image URL
  byName: string; // source subtitle / audience note
  isOffline: boolean; // true = offline centre batch (Vidyapeeth/Pathshala)
  endDate: string; // "01 Jul 2028"
  slug: string; // source URL slug
}

${importLines.join("\n")}

export const nexusBatches: NexusBatch[] = [
  ...nexusBatchesChunk0,
  ...nexusBatchesChunk1,
  ...nexusBatchesChunk2,
  ...nexusBatchesChunk3,
  ...nexusBatchesChunk4,
  ...nexusBatchesChunk5,
  ...nexusBatchesChunk6,
  ...nexusBatchesChunk7,
  ...nexusBatchesChunk8,
  ...nexusBatchesChunk9,
  ...nexusBatchesChunk10,
  ...nexusBatchesChunk11,
  ...nexusBatchesChunk12,
  ...nexusBatchesChunk13,
  ...nexusBatchesChunk14,
  ...nexusBatchesChunk15,
  ...nexusBatchesChunk16,
  ...nexusBatchesChunk17,
  ...nexusBatchesChunk18,
  ...nexusBatchesChunk19,
  ...nexusBatchesChunk20,
  ...nexusBatchesChunk21,
  ...nexusBatchesChunk22,
  ...nexusBatchesChunk23,
  ...nexusBatchesChunk24,
  ...nexusBatchesChunk25,
  ...nexusBatchesChunk26,
  ...nexusBatchesChunk27,
  ...nexusBatchesChunk28,
  ...nexusBatchesChunk29,
];
`;

// Adjust the barrel's chunk indices to match actual chunkCount
const spreadLines = [];
for (let i = 0; i < chunkCount; i++) {
  spreadLines.push(`  ...nexusBatchesChunk${i},`);
}
const finalBarrel = header.replace(
  /  \.\.\.nexusBatchesChunk\d+,[\s\S]*\];/,
  spreadLines.join("\n") + "\n];"
);

writeFileSync(join(dataDir, "nexusBatches.ts"), finalBarrel, "utf8");

console.log(`pages read: ${files.length}, raw records: ${total}, unique: ${batches.length}`);
console.log(`chunks written: ${chunkCount}, barrel: src/data/nexusBatches.ts`);
