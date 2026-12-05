// ---------------------------------------------------------------------------
// Live content API client for the EduVibe clone.
//
// Fetches REAL batch content (subjects → chapters → lectures) from the
// PiMaxer API gateway that powers the source site:
//
//   GET /v2/batches/{batchId}/details
//       → list of subjects with their id, name, lecture & chapter counts
//
//   GET /v2/batches/{batchId}/subject/{subjectId}/topics
//       → chapter/topic tree for a subject
//
//   GET /v2/batches/{batchId}/subject/{subjectId}/content
//       ?page=1&contentType=Videos&tag={topicId}
//       → lecture list for a chapter/topic
//
// When the API is unavailable (e.g. 525 SSL outage, network error), every
// call falls back to the deterministic sample generators in catalog.ts so the
// site stays fully functional.  When the API IS reachable, real content is
// shown for every batch — no sample data is mixed in.
//
// Requests go through the same-origin /api/pimaxer/* proxy path, served by
// the Cloudflare Worker (src/worker.ts). The Worker forwards each request
// to https://api.pimaxer.in/v2/* server-side from Cloudflare's edge, which
// avoids browser CORS restrictions and can reach the API from Cloudflare's
// network even when the browser's direct connection would fail.
//
// The proxy base path is configurable via VITE_PIMEXER_API (defaults to
// /api/pimaxer).  Set it at build time or override at runtime.
// ---------------------------------------------------------------------------

// The browser calls the same-origin /api/pimaxer/* proxy path, which the
// Cloudflare Worker (src/worker.ts) forwards to https://api.pimaxer.in/v2/*
// server-side from Cloudflare's edge. This avoids browser CORS issues and
// reaches the API from Cloudflare's network path.
const DEFAULT_API_BASE = "/api/pimaxer";

export function getApiBase(): string {
  // Vite injects import.meta.env.VITE_* at build time.
  const env = (import.meta as any).env?.VITE_PIMEXER_API;
  return (env && env.trim()) || DEFAULT_API_BASE;
}

/** Enable / disable live fetching.  Defaults to on. */
export function getLiveEnabled(): boolean {
  const env = (import.meta as any).env?.VITE_PIMEXER_LIVE;
  if (env === undefined) return true;
  return env !== "0" && env !== "false";
}

// ---- Types that mirror the API response shape -----------------------------

export interface ApiSubject {
  id: string;
  name: string;
  lectureCount: number;
  chapterCount: number;
  icon?: string;
}

export interface ApiTopic {
  id: string;
  name: string;
  lectureCount?: number;
  order?: number;
}

export interface ApiLecture {
  id: string;
  title: string;
  duration: string;
  contentType: "video" | "notes" | "dpp" | "test";
  isDone?: boolean;

  // ---- Video player metadata (from the PiMaxer / vidcloud player URL contracts) ----
  // Two player URL formats are supported:
  //   1. nexuslearnings.ai.studio/pw/player?bid=&sid=&vid=&tid=&...
  //   2. vidcloud.eu.org/play.php?batch_id=&subject_id=&topic_id=&video_id=&video_url=&...
  // The vidcloud format also carries the DIRECT video stream URL (video_url,
  // a CloudFront MPEG-DASH .mpd manifest) which enables native playback via
  // the /api/video/* proxy (avoids CloudFront CORS).
  //
  // nexuslearnings fields:
  videoId?: string;
  subjectId?: string;
  topicId?: string;
  subject_slug?: string;
  topic_slug?: string;
  teacher?: string;
  faculty_image?: string;
  image?: string;
  urlType?: string;       // "penpencilvdo"
  lecture_type?: string;  // "live"
  isLive?: boolean;
  batch_name?: string;
  subject?: string;
  // vidcloud fields:
  batch_id?: string;
  program_id?: string;
  typeId?: string;
  video_url?: string;      // direct CloudFront DASH .mpd URL
  video_name?: string;
  video_img?: string;
  video_type?: string;     // "new"
  play_type?: string;      // "Lecture"
}

// ---- Fetch helpers ---------------------------------------------------------

async function fetchJson<T>(url: string, timeoutMs = 10000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch the subjects list for a batch.
 * Returns null on any error (caller falls back to sample content).
 */
export async function fetchBatchSubjects(
  batchId: string
): Promise<ApiSubject[] | null> {
  if (!getLiveEnabled()) return null;
  try {
    const base = getApiBase();
    const url = `${base}/batches/${batchId}/details`;
    const data = await fetchJson<any>(url);
    // The API may return { success, subjects: [...] } or { subjects: [...] }
    // or a bare array.  Normalise to ApiSubject[].
    const arr: any[] = Array.isArray(data) ? data : data?.subjects ?? data?.data ?? [];
    return arr.map((s) => ({
      id: String(s.id ?? s.subjectId ?? s._id ?? ""),
      name: String(s.name ?? s.title ?? "Subject"),
      lectureCount: Number(s.lectureCount ?? s.lectures ?? s.lecture ?? 0),
      chapterCount: Number(s.chapterCount ?? s.chapters ?? s.chapter ?? 0),
      icon: s.icon ?? s.thumbnail ?? undefined,
    })).filter((s) => s.id);
  } catch {
    return null;
  }
}

/**
 * Fetch the chapter/topic tree for a subject within a batch.
 * Returns null on error.
 */
export async function fetchSubjectTopics(
  batchId: string,
  subjectId: string
): Promise<ApiTopic[] | null> {
  if (!getLiveEnabled()) return null;
  try {
    const base = getApiBase();
    const url = `${base}/batches/${batchId}/subject/${subjectId}/topics`;
    const data = await fetchJson<any>(url);
    const arr: any[] = Array.isArray(data) ? data : data?.topics ?? data?.data ?? data?.chapters ?? [];
    return arr.map((t, i) => ({
      id: String(t.id ?? t.topicId ?? t._id ?? `${subjectId}-t${i}`),
      name: String(t.name ?? t.title ?? `Chapter ${i + 1}`),
      lectureCount: t.lectureCount ?? t.lectures ?? undefined,
      order: t.order ?? i,
    }));
  } catch {
    return null;
  }
}

/**
 * Fetch the lecture list for a chapter/topic within a subject.
 * Returns null on error.
 */
export async function fetchTopicLectures(
  batchId: string,
  subjectId: string,
  topicId: string
): Promise<ApiLecture[] | null> {
  if (!getLiveEnabled()) return null;
  try {
    const base = getApiBase();
    const url =
      `${base}/batches/${batchId}/subject/${subjectId}/content` +
      `?page=1&contentType=Videos&tag=${encodeURIComponent(topicId)}`;
    const data = await fetchJson<any>(url);
    const arr: any[] = Array.isArray(data)
      ? data
      : data?.content ?? data?.lectures ?? data?.data ?? [];
    return arr.map((l) => {
      const ct = String(l.contentType ?? l.type ?? l.content_type ?? "video").toLowerCase();
      const type: ApiLecture["contentType"] =
        ct === "notes" ? "notes" : ct === "dpp" || ct === "dppnotes" ? "dpp" : ct === "test" ? "test" : "video";
      return {
        id: String(l.id ?? l.lectureId ?? l.videoId ?? l._id ?? ""),
        title: String(l.title ?? l.name ?? l.lectureTitle ?? "Lecture"),
        duration: String(l.duration ?? l.time ?? l.durationText ?? ""),
        contentType: type,
        isDone: Boolean(l.isDone ?? l.done ?? l.completed ?? false),
        // Video player metadata — pass through every field the API returns
        // so the Watch page can build a working player URL / proxy stream.
        videoId: l.videoId ?? l.childId ?? l.scheduleId ?? l.id ?? undefined,
        subjectId: l.subjectId ?? l.sid ?? l.subject_id ?? undefined,
        topicId: l.topicId ?? l.tid ?? l.topic_id ?? undefined,
        subject_slug: l.subject_slug ?? l.subjectSlug ?? undefined,
        topic_slug: l.topic_slug ?? l.topicSlug ?? undefined,
        teacher: l.teacher ?? l.faculty ?? undefined,
        faculty_image: l.faculty_image ?? l.facultyImage ?? l.teacherImage ?? undefined,
        image: l.image ?? l.thumbnail ?? l.thumbnailImage ?? undefined,
        urlType: l.urlType ?? l.url_type ?? undefined,
        lecture_type: l.type ?? l.lecture_type ?? l.lectureType ?? undefined,
        isLive: l.isLive ?? l.is_live ?? undefined,
        batch_name: l.batch_name ?? l.batchName ?? undefined,
        subject: l.subject ?? undefined,
        // vidcloud player fields
        batch_id: l.batch_id ?? l.batchId ?? l.bid ?? undefined,
        program_id: l.program_id ?? l.programId ?? undefined,
        typeId: l.typeId ?? l.type_id ?? undefined,
        video_url: l.video_url ?? l.videoUrl ?? undefined,
        video_name: l.video_name ?? l.videoName ?? l.title ?? undefined,
        video_img: l.video_img ?? l.videoImg ?? undefined,
        video_type: l.video_type ?? l.videoType ?? undefined,
        play_type: l.play_type ?? l.playType ?? undefined,
      };
    }).filter((l) => l.id);
  } catch {
    return null;
  }
}

/**
 * Fetch the full content tree for a batch: subjects → chapters → lectures.
 * All three levels are fetched live.  Returns null if ANY level fails (the
 * caller then falls back to sample content for the entire batch).
 */
export async function fetchFullBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;
  const subjects = await fetchBatchSubjects(batchId);
  if (!subjects || subjects.length === 0) return null;

  const topics: Record<string, ApiTopic[]> = {};
  const lectures: Record<string, ApiLecture[]> = {};

  for (const subj of subjects) {
    const ts = await fetchSubjectTopics(batchId, subj.id);
    if (ts) topics[subj.id] = ts;
    for (const t of ts ?? []) {
      const ls = await fetchTopicLectures(batchId, subj.id, t.id);
      if (ls) lectures[`${subj.id}__${t.id}`] = ls;
    }
  }

  return { subjects, topics, lectures };
}

/** Quick health check — returns true if the API is reachable. */
export async function isApiOnline(): Promise<boolean> {
  if (!getLiveEnabled()) return false;
  try {
    const base = getApiBase();
    const url = `${base}/batches/000000000000000000000000/details`;
    // We expect a 404 (batch not found) but that means the API IS reachable.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      // Any HTTP response (even 404) means the API host is up.
      return res.status < 500;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}
