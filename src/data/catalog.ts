// ---------------------------------------------------------------------------
// Batch / subject resolvers for the EduVibe clone.
//
// The batch LIST shown on /batches lives in `nexusBatches.ts` (real metadata
// imported from the source site).  Batch DETAIL content (subjects → chapters →
// lectures) is fetched LIVE from the vidcloud API (see `contentApi.ts`).
// There is NO sample content — all content comes from the live API. If the
// API is unavailable, the page shows an error state.
//
// All requests go through same-origin proxy paths served by the Cloudflare
// Worker (src/worker.ts): /api/vidcloud/* and /api/pimaxer/*.
// ---------------------------------------------------------------------------

export type Exam = "JEE" | "NEET" | "Foundation" | "Board" | "SSC" | "CUET";
export type LectureType = "video" | "notes" | "dpp" | "test";

import { nexusBatches, type NexusBatch } from "./nexusBatches";
import {
  fetchFullBatchContent,
  fetchAryaVidyaSubjectContent,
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

  // ---- Video player metadata (from the vidcloud player URL contract) ----
  batch_id?: string;
  program_id?: string;
  subjectId?: string;
  topicId?: string;
  videoId?: string;
  typeId?: string;
  video_url?: string;
  video_name?: string;
  video_img?: string;
  video_type?: string;
  play_type?: string;
  // nexus fields (fallback player)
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
  // AryaVidya fields
  findKey?: string;
  // samfygros public-player deep link
  sammy_play?: string;
  poster?: string;
  is_live?: boolean;
  schedule_id?: string;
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

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

/** Build a minimal card for a batch id not in the real map. */
function makeCardFromId(id: string): BatchCard {
  return {
    id,
    title: `Batch ${id.slice(0, 8)}`,
    tag: "Board",
    exam: "Board",
    subtitle: "Loading content…",
    students: "—",
    rating: 0,
    gradient: GRADIENTS[hashStr(id) % GRADIENTS.length],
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
        lectures: ls.map((l) => mapApiLecture(l)),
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

/** Map an ApiLecture to the internal Lecture type (shared by all live sources). */
function mapApiLecture(l: ApiLecture): Lecture {
  return {
    id: l.id,
    title: l.title,
    duration: l.duration,
    type: l.contentType === "notes" ? "notes" : l.contentType === "dpp" ? "dpp" : l.contentType === "test" ? "test" : "video",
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
    sammy_play: l.sammy_play,
  };
}

// ---- Public API ------------------------------------------------------------

/**
 * Resolve a batch by id with LIVE content from the API.
 *
 * Fetches real subjects → chapters → lectures from the vidcloud API
 * (PRIMARY) with PiMaxer fallback. Returns a Batch with real content.
 * If the API is unavailable, throws an error — the page shows an error
 * state. There is NO sample content fallback.
 *
 * This is async — callers must await it and handle loading/error states.
 */
export async function getBatchLive(id: string): Promise<Batch> {
  const real = realMap.get(id);
  const card = real ? makeCardFromReal(real) : makeCardFromId(id);

  const content = await fetchFullBatchContent(id);
  if (!content || content.subjects.length === 0) {
    throw new Error(`No content available for batch ${id}`);
  }

  const subjects = apiSubjectsToSubjects(content.subjects, content.topics, content.lectures);
  const mode = real?.isOffline ? "Offline centre" : "Online";
  return {
    ...card,
    description: `${real?.title ?? card.title} — ${card.exam} batch. ${real?.language ?? ""} ${real ? `· ${real.startedOn} to ${real.endDate}, ${mode}` : ""}. Live content from the API.`,
    subjects,
  };
}

/**
 * Synchronous batch resolution — returns ONLY metadata (no content).
 * Used by pages that need batch metadata synchronously (e.g. Watch page
 * navigation, Topic page header). For full content, use getBatchLive().
 * Returns a minimal Batch with empty subjects array — no sample content.
 */
export function getBatch(id: string): Batch {
  const real = realMap.get(id);
  const card = real ? makeCardFromReal(real) : makeCardFromId(id);
  return {
    ...card,
    description: real
      ? `${real.title} — ${real.exam} batch (${real.language}). ${real.startedOn} to ${real.endDate}.`
      : `Batch ${id.slice(0, 8)}`,
    subjects: [],
  };
}

/**
 * Fetch a single subject's content live from the API.
 * Tries AryaVidya first (PRIMARY — XOR gateway, breaks bot protection),
 * then PiMaxer as fallback.
 * If both APIs fail, throws an error — the page shows an error state.
 * There is NO sample content fallback.
 *
 * Used by the Topic page for live subject → chapter → lecture rendering.
 */
export async function getSubjectLive(
  batchId: string,
  subjectId: string,
  name: string
): Promise<Subject> {
  // Try AryaVidya first for the full subject content (topics + lectures).
  const aryavidyaContent = await fetchAryaVidyaSubjectContent(batchId, subjectId);
  if (aryavidyaContent && aryavidyaContent.topics.length > 0) {
    const chapters: Chapter[] = aryavidyaContent.topics.map((t) => {
      const ls = aryavidyaContent.lectures[`${subjectId}__${t.id}`] ?? [];
      return {
        id: t.id,
        name: t.name,
        lectures: ls.map((l) => mapApiLecture(l)),
      };
    });
    return { id: subjectId, name, icon: "📘", chapters };
  }

  // Fall back to PiMaxer.
  const topics = await fetchSubjectTopics(batchId, subjectId);
  if (topics && topics.length > 0) {
    const chapters: Chapter[] = [];
    for (const t of topics) {
      const ls = await fetchTopicLectures(batchId, subjectId, t.id);
      chapters.push({ id: t.id, name: t.name, lectures: (ls ?? []).map((l) => mapApiLecture(l)) });
    }
    return { id: subjectId, name, icon: "📘", chapters };
  }

  throw new Error(`No content available for subject ${subjectId} in batch ${batchId}`);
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
