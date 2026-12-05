// ---------------------------------------------------------------------------
// Real batch catalog imported from two public sources:
//   1. https://pw.live/ — public "All Batches" listing API
//      (/api/public/catalog/get-Batches.json, pages 1-8, 500 records/page)
//   2. https://rarestudy.github.io/rarestudy/batches.json
//      (14,201 batches, fetched 2026-11-08)
//
// This is FACTUAL listing metadata only: course titles, ids, exam, language,
// price, dates, banner URLs. It does NOT include any copyrighted lecture/
// video/note content. The batch detail, subject and lecture pages are
// generated as SAMPLE content in `catalog.ts` (getBatch) so the UI is
// functional without redistributing the source's paid material. Point
// getBatch() at your own rights-cleared data to replace it.
//
// Combined unique batches: 14811 across 30 chunked
// data modules. Prices are shown "Free / 100% OFF" to match the source site;
// `mrp` is the source's struck-through original (amount x 1.4).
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

import { nexusBatchesChunk0 } from "./nexusBatchesChunk000";
import { nexusBatchesChunk1 } from "./nexusBatchesChunk001";
import { nexusBatchesChunk2 } from "./nexusBatchesChunk002";
import { nexusBatchesChunk3 } from "./nexusBatchesChunk003";
import { nexusBatchesChunk4 } from "./nexusBatchesChunk004";
import { nexusBatchesChunk5 } from "./nexusBatchesChunk005";
import { nexusBatchesChunk6 } from "./nexusBatchesChunk006";
import { nexusBatchesChunk7 } from "./nexusBatchesChunk007";
import { nexusBatchesChunk8 } from "./nexusBatchesChunk008";
import { nexusBatchesChunk9 } from "./nexusBatchesChunk009";
import { nexusBatchesChunk10 } from "./nexusBatchesChunk010";
import { nexusBatchesChunk11 } from "./nexusBatchesChunk011";
import { nexusBatchesChunk12 } from "./nexusBatchesChunk012";
import { nexusBatchesChunk13 } from "./nexusBatchesChunk013";
import { nexusBatchesChunk14 } from "./nexusBatchesChunk014";
import { nexusBatchesChunk15 } from "./nexusBatchesChunk015";
import { nexusBatchesChunk16 } from "./nexusBatchesChunk016";
import { nexusBatchesChunk17 } from "./nexusBatchesChunk017";
import { nexusBatchesChunk18 } from "./nexusBatchesChunk018";
import { nexusBatchesChunk19 } from "./nexusBatchesChunk019";
import { nexusBatchesChunk20 } from "./nexusBatchesChunk020";
import { nexusBatchesChunk21 } from "./nexusBatchesChunk021";
import { nexusBatchesChunk22 } from "./nexusBatchesChunk022";
import { nexusBatchesChunk23 } from "./nexusBatchesChunk023";
import { nexusBatchesChunk24 } from "./nexusBatchesChunk024";
import { nexusBatchesChunk25 } from "./nexusBatchesChunk025";
import { nexusBatchesChunk26 } from "./nexusBatchesChunk026";
import { nexusBatchesChunk27 } from "./nexusBatchesChunk027";
import { nexusBatchesChunk28 } from "./nexusBatchesChunk028";
import { nexusBatchesChunk29 } from "./nexusBatchesChunk029";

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
