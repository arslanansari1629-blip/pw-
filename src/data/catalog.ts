// ---------------------------------------------------------------------------
// SAMPLE catalog for the EduVibe clone.
//
// This module GENERATES a 19,000-entry batch catalog deterministically so the
// clone demonstrates real scale (search / filter / pagination / detail). Every
// entry here is placeholder data. Replace `makeCatalog()` output with your own
// rights-cleared batch list (e.g. fetch from your API or import a JSON/CSV) —
// the rest of the app works unchanged as long as items match `BatchCard`.
// ---------------------------------------------------------------------------

export type Exam = "JEE" | "NEET" | "Foundation" | "Board" | "SSC" | "CUET";
export type LectureType = "video" | "notes" | "dpp";

import { nexusBatches, type NexusBatch } from "./nexusBatches";

export interface Lecture {
  id: string;
  title: string;
  duration: string;
  type: LectureType;
  done?: boolean;
}

export interface Chapter {
  id: string;
  name: string;
  lectures: Lecture[];
}

export interface Subject {
  id: string;
  name: string;
  icon: string;
  chapters: Chapter[];
}

export interface Batch {
  id: string;
  title: string;
  tag: string;
  exam: string;
  subtitle: string;
  description: string;
  students: string;
  rating: number;
  gradient: string;
  image?: string;
  subjects: Subject[];
}

/** Lightweight record used for the list/grid. */
export interface BatchCard {
  id: string;
  title: string;
  tag: string;
  exam: string;
  subtitle: string;
  students: string;
  rating: number;
  gradient: string;
  image?: string;
}

export const TOTAL = 19000;

const EXAMS: Exam[] = ["JEE", "NEET", "Foundation", "Board", "SSC", "CUET"];

const SERIES: Record<Exam, string[]> = {
  JEE: ["Lakshya", "Arjuna", "Prayas", "Udaan", "Saksham", "Aim", "Rise"],
  NEET: ["Yakeen", "Arjuna NEET", "Prayas NEET", "Diksha", "Nishchay"],
  Foundation: ["Foundation", "Vidyapeeth", "Ignite", "Shiksha"],
  Board: ["Board Crash", "CBSE Pro", "Sample Paper", "Revision"],
  SSC: ["SSC CGL", "SSC CHSL", "SSC GD", "GN"],
  CUET: ["CUET UG", "Domain", "Language"],
};

const TAGS: Record<Exam, string[]> = {
  JEE: ["Class 11", "Class 12", "Dropper", "Crash"],
  NEET: ["Class 11", "Class 12", "Dropper", "Crash"],
  Foundation: ["Class 9", "Class 10", "Class 8"],
  Board: ["Class 10", "Class 12"],
  SSC: ["Tier 1", "Tier 2", "Pre"],
  CUET: ["Domain", "Language", "General"],
};

const GRADIENTS = [
  "linear-gradient(135deg,#ffd02f,#f5b800 60%,#ff8a3d)",
  "linear-gradient(135deg,#21c267,#0fa558 60%,#1bd1b0)",
  "linear-gradient(135deg,#7c5cff,#5b3df0 60%,#a06bff)",
  "linear-gradient(135deg,#ff6a3d,#ff3d6e 60%,#ff9a3d)",
  "linear-gradient(135deg,#3dc6ff,#3d7bff 60%,#6b9bff)",
  "linear-gradient(135deg,#ffd02f,#ff7a3d 60%,#ff5d8a)",
  "linear-gradient(135deg,#2ee6c8,#13b8a6 60%,#3affd0)",
  "linear-gradient(135deg,#ff8a3d,#ff5d5d 60%,#ffb03d)",
];

const SUBJECTS = [
  { name: "Physics", icon: "⚛️" },
  { name: "Chemistry", icon: "🧪" },
  { name: "Mathematics", icon: "📐" },
  { name: "Biology", icon: "🧬" },
  { name: "English", icon: "📚" },
  { name: "Reasoning", icon: "🧠" },
  { name: "General Studies", icon: "🌐" },
];

const CHAPTER_NAMES = [
  "Unit 1 — Basics",
  "Unit 2 — Core Concepts",
  "Unit 3 — Advanced",
  "Unit 4 — Practice",
  "Unit 5 — Revision",
  "Unit 6 — Mock & PYQ",
];

const LECTURE_TITLES = [
  "Introduction",
  "Important Concepts",
  "Solved Examples",
  "Previous Year Questions",
  "Doubt Clearing",
  "Quick Revision",
  "MCQ Practice",
  "Numerical Problems",
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Build one catalog card from its index (deterministic). */
export function makeCard(i: number): BatchCard {
  const rng = mulberry32(hashStr("card" + i));
  const exam = EXAMS[Math.floor(rng() * EXAMS.length)];
  const series = SERIES[exam][Math.floor(rng() * SERIES[exam].length)];
  const tag = TAGS[exam][Math.floor(rng() * TAGS[exam].length)];
  const year = 2024 + Math.floor(rng() * 4);
  const grad = GRADIENTS[Math.floor(rng() * GRADIENTS.length)];
  const students = Math.floor(rng() * 900) + 40 + (rng() > 0.5 ? "K" : "");
  const rating = +(4.5 + rng() * 0.5).toFixed(1);
  return {
    id: "b" + i,
    title: `${series} ${exam} ${year}`,
    tag,
    exam,
    subtitle: `${series} batch for ${exam} ${tag} aspirants`,
    students,
    rating,
    gradient: grad,
  };
}

/** Generate `count` catalog cards. */
export function makeCatalog(count: number = TOTAL): BatchCard[] {
  const out: BatchCard[] = new Array(count);
  for (let i = 0; i < count; i++) out[i] = makeCard(i);
  return out;
}

/** Expand a card into a full Batch (subjects/chapters/lectures) on demand. */
export function buildBatchDetail(card: BatchCard): Batch {
  const rng = mulberry32(hashStr(card.id));
  const nSubj = 3 + Math.floor(rng() * 3);
  const subjects: Subject[] = [];
  const used = new Set<number>();
  for (let s = 0; s < nSubj; s++) {
    let idx = Math.floor(rng() * SUBJECTS.length);
    while (used.has(idx)) idx = (idx + 1) % SUBJECTS.length;
    used.add(idx);
    const subj = SUBJECTS[idx];
    const nCh = 2 + Math.floor(rng() * 3);
    const chapters: Chapter[] = [];
    for (let c = 0; c < nCh; c++) {
      const nLec = 3 + Math.floor(rng() * 4);
      const lectures: Lecture[] = [];
      for (let l = 0; l < nLec; l++) {
        const t = rng();
        const type: LectureType = t < 0.7 ? "video" : t < 0.85 ? "notes" : "dpp";
        const unit = CHAPTER_NAMES[c].split(" — ")[1] ?? CHAPTER_NAMES[c];
        const dur =
          type === "video"
            ? `${30 + Math.floor(rng() * 40)}:${pad2(Math.floor(rng() * 60))}`
            : type === "notes"
            ? "PDF"
            : `${15 + Math.floor(rng() * 20)} Qs`;
        lectures.push({
          id: `${card.id}-s${s}-c${c}-l${l}`,
          title: `${LECTURE_TITLES[l % LECTURE_TITLES.length]} — ${unit}`,
          duration: dur,
          type,
          done: rng() > 0.6,
        });
      }
      chapters.push({ id: `${card.id}-s${s}-c${c}`, name: CHAPTER_NAMES[c], lectures });
    }
    subjects.push({ id: `${card.id}-s${s}`, name: subj.name, icon: subj.icon, chapters });
  }
  return {
    ...card,
    description: `${card.title} — a complete ${card.exam} preparation batch covering all subjects with live lectures, DPPs and notes.`,
    subjects,
  };
}

/** Build a deterministic sample card from ANY id (e.g. a PW batchId). */
export function makeCardFromId(id: string): BatchCard {
  const rng = mulberry32(hashStr(id));
  const exam = EXAMS[Math.floor(rng() * EXAMS.length)];
  const series = SERIES[exam][Math.floor(rng() * SERIES[exam].length)];
  const tag = TAGS[exam][Math.floor(rng() * TAGS[exam].length)];
  const year = 2024 + Math.floor(rng() * 4);
  const grad = GRADIENTS[Math.floor(rng() * GRADIENTS.length)];
  const students = Math.floor(rng() * 900) + 40 + (rng() > 0.5 ? "K" : "");
  const rating = +(4.5 + rng() * 0.5).toFixed(1);
  return {
    id,
    title: `${series} ${exam} ${year}`,
    tag,
    exam,
    subtitle: `Batch ${id.slice(0, 8)} — ${series} for ${exam} ${tag} aspirants`,
    students,
    rating,
    gradient: grad,
  };
}

/** Map of real batch ids (from nexuslearnings.ai.studio/pw/) → metadata. */
const realMap = new Map<string, NexusBatch>(nexusBatches.map((b) => [b.id, b]));

/** Build a card from a real scraped batch (title/exam/image preserved). */
function makeCardFromReal(r: NexusBatch): BatchCard {
  return {
    id: r.id,
    title: r.title,
    tag: r.exam,
    exam: r.exam,
    subtitle: `${r.language} · ${r.status} · Started ${r.startedOn}`,
    students: "—",
    rating: 4.9,
    gradient: GRADIENTS[hashStr(r.id) % GRADIENTS.length],
    image: r.image,
  };
}

/** Resolve a batch by id. If the id matches a real scraped batch, the title/
 *  exam/image are preserved and only the subjects/lectures are generated as
 *  sample content. Otherwise a deterministic sample batch is derived. */
export function getBatch(id: string): Batch | undefined {
  const real = realMap.get(id);
  if (real) {
    const card = makeCardFromReal(real);
    const batch = buildBatchDetail(card);
    return {
      ...batch,
      description: `${real.title} — ${real.exam} batch (${real.language}). Sample subjects & lectures shown; connect your own content source.`,
    };
  }
  if (id.startsWith("b")) {
    const n = parseInt(id.slice(1), 10);
    if (!Number.isNaN(n)) return buildBatchDetail(makeCard(n));
  }
  return buildBatchDetail(makeCardFromId(id));
}

/** Build a deterministic sample Subject for a (batchId, subjectId) pair — used
 *  to render the original site's /study/topic?batchId=&subjectId=&name= pages.
 *  `name` is only used for display, not for the seed. */
export function getSubjectByIds(
  batchId: string,
  subjectId: string,
  name: string
): Subject {
  const rng = mulberry32(hashStr(batchId + "::" + subjectId));
  const nCh = 3 + Math.floor(rng() * 4);
  const chapters: Chapter[] = [];
  for (let c = 0; c < nCh; c++) {
    const nLec = 4 + Math.floor(rng() * 5);
    const lectures: Lecture[] = [];
    for (let l = 0; l < nLec; l++) {
      const t = rng();
      const type: LectureType = t < 0.7 ? "video" : t < 0.85 ? "notes" : "dpp";
      const unit = CHAPTER_NAMES[c].split(" — ")[1] ?? CHAPTER_NAMES[c];
      const dur =
        type === "video"
          ? `${30 + Math.floor(rng() * 40)}:${pad2(Math.floor(rng() * 60))}`
          : type === "notes"
          ? "PDF"
          : `${15 + Math.floor(rng() * 20)} Qs`;
      lectures.push({
        id: `t_${batchId}_${subjectId}_${c}_${l}`,
        title: `${LECTURE_TITLES[l % LECTURE_TITLES.length]} — ${unit}`,
        duration: dur,
        type,
        done: rng() > 0.6,
      });
    }
    chapters.push({ id: `t_${batchId}_${subjectId}_${c}`, name: CHAPTER_NAMES[c], lectures });
  }
  return { id: subjectId, name: name || "Subject", icon: "📘", chapters };
}

/** Filter the catalog by free-text query + exam tab. */
export function searchCatalog(
  cards: BatchCard[],
  query: string,
  exam: string
): BatchCard[] {
  const q = query.trim().toLowerCase();
  return cards.filter((b) => {
    const okExam = exam === "All" || b.exam === exam;
    const okQ =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.subtitle.toLowerCase().includes(q) ||
      b.tag.toLowerCase().includes(q);
    return okExam && okQ;
  });
}
