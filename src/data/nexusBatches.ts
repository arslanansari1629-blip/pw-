// ---------------------------------------------------------------------------
// Real batch catalog imported from https://pw.live/ — its public "All Batches"
// listing API (/api/public/catalog/get-Batches.json, pages 1-30, 500 records
// per page, fetched 2026-12-04). This is FACTUAL listing metadata only:
// course titles, ids, exam, language, price, dates, banner URLs.
//
// It does NOT include any copyrighted lecture/video/note content. The batch
// detail, subject and lecture pages are generated as SAMPLE content in
// `catalog.ts` (getBatch) so the UI is functional without redistributing
// the source's paid material. Point getBatch() at your own rights-cleared
// data to replace it.
//
// Note: the source catalog holds 14,719 batches; this file carries all of them
// across 9 chunked data modules. Prices are shown "Free / 100% OFF"
// to match the source site; `mrp` is the source's struck-through original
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

import { nexusBatchesChunk0 } from "./nexusBatchesChunk000";
import { nexusBatchesChunk1 } from "./nexusBatchesChunk001";
import { nexusBatchesChunk2 } from "./nexusBatchesChunk002";
import { nexusBatchesChunk3 } from "./nexusBatchesChunk003";
import { nexusBatchesChunk4 } from "./nexusBatchesChunk004";
import { nexusBatchesChunk5 } from "./nexusBatchesChunk005";
import { nexusBatchesChunk6 } from "./nexusBatchesChunk006";
import { nexusBatchesChunk7 } from "./nexusBatchesChunk007";
import { nexusBatchesChunk8 } from "./nexusBatchesChunk008";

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
];
