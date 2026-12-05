// ---------------------------------------------------------------------------
// Batch / subject generators + resolvers for the clone.
//
// The batch LIST shown on /batches lives in `nexusBatches.ts` (real metadata
// imported from the source site).  Batch DETAIL content (subjects → chapters →
// lectures) is fetched LIVE from the PiMaxer API gateway (see `contentApi.ts`).
// When the API is unavailable, deterministic sample content is generated so the
// UI stays fully functional.  Swap the API base / content source as needed.
// ---------------------------------------------------------------------------

export type Exam = "JEE" | "NEET" | "Foundation" | "Board" | "SSC" | "CUET";
export type LectureType = "video" | "notes" | "dpp";

import { nexusBatches, type NexusBatch } from "./nexusBatches";
import {
  fetchFullBatchContent,
  fetchSubjectTopics,
  fetchTopicLectures,
  type ApiSubject,
  type ApiTopic,
  type ApiLecture,
} from "../lib/contentApi";

export interface Lecture {
  id: string;
  title: string;
  duration: string;
  type: LectureType;
  done?: boolean;

  // ---- Video player metadata (from the PiMaxer / vidcloud player URL contracts) ----
  // nexuslearnings player fields:
  videoId?: string;
  subjectId?: string;
  topicId?: string;
  subject_slug?: string;
  topic_slug?: string;
  teacher?: string;
  faculty_image?: string;
  image?: string;
  urlType?: string;
  lecture_type?: string;
  isLive?: boolean;
  batch_name?: string;
  subject?: string;
  // vidcloud player fields:
  batch_id?: string;
  program_id?: string;
  typeId?: string;
  video_url?: string;
  video_name?: string;
  video_img?: string;
  video_type?: string;
  play_type?: string;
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

// ---- Sample content generators (fallback when API is unavailable) ---------

/** Expand a card into a full Batch (subjects/chapters/lectures) as sample content. */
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

/** Deterministic sample card for any id the clone has no metadata for yet. */
export function makeCardFromId(id: string): BatchCard {
  const rng = mulberry32(hashStr(id));
  const exams = ["JEE", "NEET", "Foundation", "Board", "SSC", "CUET"];
  const exam = exams[Math.floor(rng() * exams.length)];
  const grad = GRADIENTS[Math.floor(rng() * GRADIENTS.length)];
  const rating = +(4.5 + rng() * 0.5).toFixed(1);
  return {
    id,
    title: `Batch ${id.slice(0, 8)}`,
    tag: exam,
    exam,
    subtitle: `Sample batch generated for id ${id.slice(0, 8)}`,
    students: "—",
    rating,
    gradient: grad,
  };
}

// ---- Real batch metadata mapping --------------------------------------------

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

// ---- Live content: convert API responses to internal types ------------------

/** Convert API subjects to internal Subject[] with chapters/lectures. */
function apiSubjectsToSubjects(
  subjects: ApiSubject[],
  topics: Record<string, ApiTopic[]>,
  lectures: Record<string, ApiLecture[]>
): Subject[] {
  return subjects.map((s) => {
    const ts = topics[s.id] ?? [];
    const chapters: Chapter[] = ts.map((t) => {
      const ls = lectures[`${s.id}__${t.id}`] ?? [];
      return {
        id: t.id,
        name: t.name,
        lectures: ls.map((l) => ({
          id: l.id,
          title: l.title,
          duration: l.duration,
          type: l.contentType === "notes" ? "notes" : l.contentType === "dpp" ? "dpp" : "video",
          done: l.isDone,
          videoId: l.videoId,
          subjectId: l.subjectId,
          topicId: l.topicId,
          subject_slug: l.subject_slug,
          topic_slug: l.topic_slug,
          teacher: l.teacher,
          faculty_image: l.faculty_image,
          image: l.image,
          urlType: l.urlType,
          lecture_type: l.lecture_type,
          isLive: l.isLive,
          batch_name: l.batch_name,
          subject: l.subject,
          batch_id: l.batch_id,
          program_id: l.program_id,
          typeId: l.typeId,
          video_url: l.video_url,
          video_name: l.video_name,
          video_img: l.video_img,
          video_type: l.video_type,
          play_type: l.play_type,
        })),
      };
    });
    return {
      id: s.id,
      name: s.name,
      icon: s.icon ?? "📘",
      chapters,
    };
  });
}

// ---- Public API ------------------------------------------------------------

/**
 * Resolve a batch by id with LIVE content from the API.
 *
 * Tries to fetch real subjects → chapters → lectures from the PiMaxer API.
 * On success, returns a Batch with real content.  On any failure (API down,
 * network error, empty response), falls back to deterministic sample content
 * so the page always renders.
 *
 * This is async — callers must await it and handle loading/error states.
 */
export async function getBatchLive(id: string): Promise<Batch> {
  const real = realMap.get(id);
  const card = real ? makeCardFromReal(real) : makeCardFromId(id);

  const content = await fetchFullBatchContent(id);
  if (content && content.subjects.length > 0) {
    const subjects = apiSubjectsToSubjects(content.subjects, content.topics, content.lectures);
    const mode = real?.isOffline ? "Offline centre" : "Online";
    return {
      ...card,
      description: `${real?.title ?? card.title} — ${card.exam} batch. ${real?.language ?? ""} ${real ? `· ${real.startedOn} to ${real.endDate}, ${mode}` : ""}. Live content from the API.`,
      subjects,
    };
  }

  // API unavailable — fall back to sample content.
  const sample = buildBatchDetail(card);
  if (real) {
    const mode = real.isOffline ? "Offline centre" : "Online";
    sample.description = `${real.title} — ${real.exam} batch (${real.language}). ${real.startedOn} to ${real.endDate}, ${mode}. Content source temporarily unavailable; showing sample structure.`;
  }
  return sample;
}

/**
 * Synchronous batch resolution (sample content only).
 * Used by pages that need a synchronous fallback (e.g. Watch page navigation).
 * For live content, use getBatchLive() instead.
 */
export function getBatch(id: string): Batch {
  const real = realMap.get(id);
  if (real) {
    const card = makeCardFromReal(real);
    const batch = buildBatchDetail(card);
    const mode = real.isOffline ? "Offline centre" : "Online";
    batch.description = `${real.title} — ${real.exam} batch (${real.language}). ${real.startedOn} to ${real.endDate}, ${mode}. Sample subjects & lectures shown; connect your own content source.`;
    return batch;
  }
  return buildBatchDetail(makeCardFromId(id));
}

/**
 * Build a deterministic sample Subject for a (batchId, subjectId) pair — used
 * to render the original site's /study/topic?batchId=&subjectId=&name= pages.
 * `name` is only used for display, not for the seed.
 */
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

/**
 * Fetch a single subject's content live from the API, falling back to sample.
 * Used by the Topic page for live subject → chapter → lecture rendering.
 */
export async function getSubjectLive(
  batchId: string,
  subjectId: string,
  name: string
): Promise<Subject> {
  const [topics, sample] = await Promise.all([
    fetchSubjectTopics(batchId, subjectId),
    Promise.resolve(getSubjectByIds(batchId, subjectId, name)),
  ]);

  if (topics && topics.length > 0) {
    const chapters: Chapter[] = [];
    for (const t of topics) {
      const ls = await fetchTopicLectures(batchId, subjectId, t.id);
      const lectures: Lecture[] = (ls ?? []).map((l) => ({
        id: l.id,
        title: l.title,
        duration: l.duration,
        type: l.contentType === "notes" ? "notes" : l.contentType === "dpp" ? "dpp" : "video",
        done: l.isDone,
        videoId: l.videoId,
        subjectId: l.subjectId,
        topicId: l.topicId,
        subject_slug: l.subject_slug,
        topic_slug: l.topic_slug,
        teacher: l.teacher,
        faculty_image: l.faculty_image,
        image: l.image,
        urlType: l.urlType,
        lecture_type: l.lecture_type,
        isLive: l.isLive,
        batch_name: l.batch_name,
        subject: l.subject,
        batch_id: l.batch_id,
        program_id: l.program_id,
        typeId: l.typeId,
        video_url: l.video_url,
        video_name: l.video_name,
        video_img: l.video_img,
        video_type: l.video_type,
        play_type: l.play_type,
      }));
      chapters.push({ id: t.id, name: t.name, lectures });
    }
    return { id: subjectId, name, icon: sample.icon, chapters };
  }
  return sample;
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
