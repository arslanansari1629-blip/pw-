// One-off generator: reads raw/page*.json (fetched from the pw.live public
// "All Batches" listing API, get-Batches.json?page=N&limit=500) AND
// raw/page_remaining.json (from rarestudy.github.io/rarestudy/batches.json),
// dedupes by id, maps fields to the NexusBatch shape used by the React app,
// and writes chunked TS data modules behind a barrel (src/data/nexusBatches.ts).
//
// With ~14,800 records a single TS file would be ~5MB+, which risks build/bundle
// issues. Instead we emit src/data/nexusBatchesChunk000.ts, ...Chunk029.ts
// (500 records each) and a barrel src/data/nexusBatches.ts that imports them.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const CHUNK_SIZE = 500;

// --- Read pw.live API pages (pages 1-8, fields: id, name, byName, class,
//     exam, language, photo, amount, start_date, end_date, slug, isOffline) ---
const apiFiles = readdirSync(join(root, "raw"))
  .filter((f) => /^page\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

// --- Read rarestudy batches (fields: _id, name, byName, slug, language,
//     startDate, endDate, feeTotal, type, previewImage, subBatches) ---
const rarestudyFile = "page_remaining.json";

const seen = new Map();
let total = 0;

// Process pw.live API pages
for (const f of apiFiles) {
  const data = JSON.parse(readFileSync(join(root, "raw", f), "utf8"));
  const batches = Array.isArray(data) ? data : (data.batches || []);
  for (const b of batches) {
    total++;
    if (!seen.has(b.id)) seen.set(b.id, b);
  }
}

// Process rarestudy batches — map fields to match the API shape
const rarestudyRaw = JSON.parse(readFileSync(join(root, "raw", rarestudyFile), "utf8"));
for (const b of rarestudyRaw) {
  total++;
  if (!seen.has(b._id)) {
    seen.set(b._id, {
      id: b._id,
      name: b.name,
      byName: b.byName || "",
      slug: b.slug || "",
      language: b.language || "English",
      start_date: b.startDate,
      end_date: b.endDate,
      amount: b.feeTotal,
      exam: "",
      photo: b.previewImage || "",
      isOffline: false,
      _type: b.type,
    });
  }
}

const batches = [...seen.values()];

// Derived display fields (mirror the source site's card UI):
// - price: "Free" (source shows everything as free/100% off on the listing)
// - mrp: struck-through original = Math.round(amount * 1.4)
// - status: Ongoing when end date is still ahead, else Completed
const TODAY = new Date("2026-12-04T00:00:00Z");

function parseDate(s) {
  if (!s) return null;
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
    startedOn: b.start_date || "",
    price,
    mrp,
    discount,
    image: b.photo || "",
    byName: b.byName || "",
    isOffline: Boolean(b.isOffline),
    endDate: b.end_date || "",
    slug: b.slug || "",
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
const spreadLines = [];
for (let i = 0; i < chunkCount; i++) {
  spreadLines.push(`  ...nexusBatchesChunk${i},`);
}

const header = `// ---------------------------------------------------------------------------
// Real batch catalog imported from two public sources:
//   1. https://pw.live/ — public "All Batches" listing API
//      (/api/public/catalog/get-Batches.json, pages 1-8, 500 records/page)
//   2. https://rarestudy.github.io/rarestudy/batches.json
//      (14,201 batches, fetched 2026-11-08)
//
// This is FACTUAL listing metadata only: course titles, ids, exam, language,
// price, dates, banner URLs. It does NOT include any copyrighted lecture/
// video/note content. The batch detail, subject and lecture pages are
// generated as SAMPLE content in \`catalog.ts\` (getBatch) so the UI is
// functional without redistributing the source's paid material. Point
// getBatch() at your own rights-cleared data to replace it.
//
// Combined unique batches: ${batches.length} across ${chunkCount} chunked
// data modules. Prices are shown "Free / 100% OFF" to match the source site;
// \`mrp\` is the source's struck-through original (amount x 1.4).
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
${spreadLines.join("\n")}
];
`;

writeFileSync(join(dataDir, "nexusBatches.ts"), header, "utf8");

console.log(`pages read: ${apiFiles.length} + ${rarestudyFile}, raw records: ${total}, unique: ${batches.length}`);
console.log(`chunks written: ${chunkCount}, barrel: src/data/nexusBatches.ts`);
