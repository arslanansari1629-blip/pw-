// ---------------------------------------------------------------------------
// Ultra-advanced live content API client for the EduVibe clone.
//
// Fetches ALL real content (subjects → chapters → lectures) from the
// vidcloud.eu.org API, tried as the PRIMARY source, with PiMaxer as fallback.
//
//   1. Vidcloud API (https://vidcloud.eu.org/api/*) — PRIMARY. Returns
//      subjects → topics → lectures with DIRECT video stream URLs (video_url,
//      CloudFront DASH .mpd manifests) for native playback. Accessed via the
//      /api/vidcloud/* proxy which handles token generation and auth headers.
//      The proxy also caches responses server-side for 5 minutes.
//
//   2. PiMaxer API (https://api.pimaxer.in/v2/*) — FALLBACK. Same content
//      tree but without direct video URLs.
//      GET /v2/batches/{batchId}/details          → subjects list
//      GET /v2/batches/{batchId}/subject/{sid}/topics    → chapters
//      GET /v2/batches/{batchId}/subject/{sid}/content?tag={tid}  → lectures
//
// When both APIs are unavailable, every call falls back to deterministic
// sample generators in catalog.ts so the site stays fully functional.
//
// The vidcloud fetcher is ULTRA-ROBUST: it tries many endpoint patterns,
// deeply normalises arbitrary response shapes, and performs multi-stage
// fetching (batch → subjects → topics → lectures) when the batch endpoint
// doesn't include the full tree.
//
// All requests go through same-origin proxy paths served by the Cloudflare
// Worker (src/worker.ts): /api/vidcloud/* and /api/pimaxer/*.
// ---------------------------------------------------------------------------

const DEFAULT_API_BASE = "/api/pimaxer";
const VIDCLOUD_API_BASE = "/api/vidcloud";
const VIDCLOUD_ROOT_BASE = "/api/vidcloud/_root";

export function getApiBase(): string {
  const env = (import.meta as any).env?.VITE_PIMEXER_API;
  return (env && env.trim()) || DEFAULT_API_BASE;
}

/** Enable / disable live fetching.  Defaults to on. */
export function getLiveEnabled(): boolean {
  const env = (import.meta as any).env?.VITE_PIMEXER_LIVE;
  if (env === undefined) return true;
  return env !== "0" && env !== "false";
}

// ---- Types that mirror the API response shape ----------------------------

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

  // ---- Video player metadata (from the vidcloud player URL contract) ----
  // vidcloud.eu.org/play.php params:
  //   batch_id, program_id, subject_id, topic_id, video_id, typeId,
  //   video_url, video_name, video_img, video_type, play_type
  // nexuslearnings.ai.studio/pw/player params (fallback):
  //   bid, sid, vid, tid, subject_slug, topic_slug, title, batchId,
  //   subjectId, childId, videoId, scheduleId, topicId, urlType, type,
  //   isLive, batch_name, teacher, subject, faculty_image, image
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
  // nexus fields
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
}

// ---- Fetch helpers -------------------------------------------------------

async function fetchJson<T>(url: string, timeoutMs = 10000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      // Non-JSON response (e.g., HTML WAF page, plain text).
      throw new Error(`Non-JSON response from ${url} (content-type: ${res.headers.get("content-type") ?? "unknown"})`);
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch a raw response from the vidcloud proxy with debug info.
 * Returns the response text and status, including upstream debug headers.
 * Used for diagnostics — not for normal content fetching.
 */
export async function fetchVidcloudDiagnostics(): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(`${VIDCLOUD_API_BASE}/_diagnose`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Diagnostics HTTP ${res.status}`);
    return (await res.json()) as Record<string, any>;
  } catch (err: any) {
    return { error: err?.message ?? "Diagnostics fetch failed" };
  }
}

// ---------------------------------------------------------------------------
// Deep normalization helpers — handle ANY response shape the API might return
// ---------------------------------------------------------------------------

/**
 * Deeply search an object tree for an array of subjects.
 * Handles many nesting levels: { data: { subjects: [...] } },
 * { batch: { data: [{ subjects: [...] }] } }, bare arrays, etc.
 */
function findSubjectsArray(obj: any, depth = 0): any[] | null {
  if (!obj || depth > 6) return null;

  // Bare array of subjects.
  if (Array.isArray(obj)) {
    // If the array contains objects with subject-like fields, return it.
    if (obj.length > 0 && obj[0] && (obj[0].subjects || obj[0].name || obj[0].title || obj[0].id)) {
      // Check if these are subjects (have name/title and possibly topics/chapters).
      const looksLikeSubject = obj[0].topics ?? obj[0].chapters ?? obj[0].name ?? obj[0].title;
      if (looksLikeSubject) return obj;
    }
    // Recurse into array elements.
    for (const item of obj) {
      const found = findSubjectsArray(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  // Try known keys first.
  const subjectKeys = ["subjects", "subjects_list", "subjectList", "subject_list", "subj"];
  for (const key of subjectKeys) {
    if (Array.isArray(obj[key]) && obj[key].length > 0) {
      return obj[key];
    }
  }

  // Recurse into all object properties.
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === "object") {
      const found = findSubjectsArray(val, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Find topics/chapters array within a subject object.
 */
function findTopicsArray(subject: any, depth = 0): any[] {
  if (!subject || depth > 5) return [];
  const topicKeys = ["topics", "chapters", "topics_list", "chapter_list", "topicList", "chaptersList", "units"];
  for (const key of topicKeys) {
    if (Array.isArray(subject[key])) return subject[key];
  }
  // Recurse.
  for (const key of Object.keys(subject)) {
    const val = subject[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const found = findTopicsArray(val, depth + 1);
      if (found.length > 0) return found;
    }
    if (Array.isArray(val)) {
      // Check if array elements look like topics.
      if (val.length > 0 && val[0] && (val[0].topics || val[0].chapters || val[0].name || val[0].title || val[0].lectures)) {
        return val;
      }
    }
  }
  return [];
}

/**
 * Find lectures/videos array within a topic object.
 */
function findLecturesArray(topic: any, depth = 0): any[] {
  if (!topic || depth > 5) return [];
  const lectureKeys = [
    "lectures", "videos", "lecture_list", "video_list", "lectureList",
    "videoList", "contents", "videos_list", "content_list", "items", "playlist",
  ];
  for (const key of lectureKeys) {
    if (Array.isArray(topic[key]) && topic[key].length > 0) return topic[key];
  }
  // Recurse.
  for (const key of Object.keys(topic)) {
    const val = topic[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const found = findLecturesArray(val, depth + 1);
      if (found.length > 0) return found;
    }
    if (Array.isArray(val) && val.length > 0 && val[0]) {
      // Check if array elements look like lectures.
      const item = val[0];
      if (item.video_url || item.video_name || item.title || item.name || item.duration || item.lecture_title) {
        return val;
      }
    }
  }
  return [];
}

/** Check if a response object is effectively empty. */
function isEmptyResponse(data: any): boolean {
  if (!data) return true;
  if (Array.isArray(data)) return data.length === 0;
  // If it has a subjects array (even empty), it's not empty.
  if (Array.isArray(data.subjects) || Array.isArray(data.topics) || Array.isArray(data.lectures)) {
    return data.subjects?.length === 0 && data.topics?.length === 0 && data.lectures?.length === 0;
  }
  // If we found no subjects anywhere, it's empty.
  return findSubjectsArray(data) === null;
}

/** Normalize a raw lecture object to ApiLecture — handles many field name variants. */
function normalizeLecture(l: any): ApiLecture {
  if (!l) return { id: "", title: "Lecture", duration: "", contentType: "video" };
  const ct = String(
    l.contentType ?? l.content_type ?? l.type ?? l.lectureType ?? l.lecture_type ??
    l.videoType ?? l.video_type ?? "video"
  ).toLowerCase();
  let type: ApiLecture["contentType"] = "video";
  if (ct.includes("note") || ct === "pdf") type = "notes";
  else if (ct.includes("dpp") || ct.includes("note")) type = "dpp";
  else if (ct.includes("test") || ct.includes("exam") || ct.includes("quiz")) type = "test";

  return {
    id: String(
      l.id ?? l.lectureId ?? l.lecture_id ?? l.videoId ?? l.video_id ??
      l.videoID ?? l._id ?? l.video?.id ?? l.childId ?? l.child_id ?? ""
    ),
    title: String(
      l.title ?? l.name ?? l.lectureTitle ?? l.lecture_title ??
      l.video_name ?? l.videoName ?? l.video?.name ?? l.video?.title ?? "Lecture"
    ),
    duration: String(
      l.duration ?? l.time ?? l.durationText ?? l.duration_text ??
      l.videoDuration ?? l.video?.duration ?? ""
    ),
    contentType: type,
    isDone: Boolean(l.isDone ?? l.done ?? l.completed ?? l.is_done ?? l.watched ?? false),

    // vidcloud player fields
    batch_id: l.batch_id ?? l.batchId ?? l.batchID ?? l.bid ?? undefined,
    program_id: l.program_id ?? l.programId ?? l.programID ?? undefined,
    subjectId: l.subjectId ?? l.subject_id ?? l.subjectID ?? l.sid ?? l.subject?.id ?? undefined,
    topicId: l.topicId ?? l.topic_id ?? l.topicID ?? l.tid ?? l.topic?.id ?? undefined,
    videoId: l.videoId ?? l.video_id ?? l.videoID ?? l.id ?? l.childId ?? l.child_id ?? undefined,
    typeId: l.typeId ?? l.type_id ?? l.typeID ?? l.type?.id ?? undefined,
    video_url: l.video_url ?? l.videoUrl ?? l.videoURL ?? l.video?.url ?? l.url ?? l.stream_url ?? l.streamUrl ?? undefined,
    video_name: l.video_name ?? l.videoName ?? l.video?.name ?? l.video?.title ?? undefined,
    video_img: l.video_img ?? l.videoImg ?? l.video?.img ?? l.video?.image ?? l.video?.thumbnail ?? undefined,
    video_type: l.video_type ?? l.videoType ?? l.video?.type ?? undefined,
    play_type: l.play_type ?? l.playType ?? undefined,

    // nexus fields
    subject_slug: l.subject_slug ?? l.subjectSlug ?? undefined,
    topic_slug: l.topic_slug ?? l.topicSlug ?? undefined,
    teacher: l.teacher ?? l.faculty ?? l.mentor ?? undefined,
    faculty_image: l.faculty_image ?? l.facultyImage ?? l.teacherImage ?? undefined,
    image: l.image ?? l.thumbnail ?? l.thumbnailImage ?? l.video_img ?? l.videoImg ?? undefined,
    urlType: l.urlType ?? l.url_type ?? undefined,
    lecture_type: l.lecture_type ?? l.lectureType ?? l.type ?? undefined,
    isLive: l.isLive ?? l.is_live ?? undefined,
    batch_name: l.batch_name ?? l.batchName ?? undefined,
    subject: l.subject?.name ?? l.subject ?? undefined,
  };
}

/** Normalize a raw subject to ApiSubject. */
function normalizeSubject(s: any): ApiSubject {
  return {
    id: String(s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? s._id ?? ""),
    name: String(s.name ?? s.title ?? s.subjectName ?? s.subject_name ?? "Subject"),
    lectureCount: Number(s.lectureCount ?? s.lecture_count ?? s.lectures ?? s.totalLectures ?? 0),
    chapterCount: Number(s.chapterCount ?? s.chapter_count ?? s.chapters ?? s.topics ?? s.totalTopics ?? 0),
    icon: s.icon ?? s.thumbnail ?? s.image ?? s.subjectIcon ?? undefined,
  };
}

/** Normalize a raw topic to ApiTopic. */
function normalizeTopic(t: any, index: number, subjectId?: string): ApiTopic {
  return {
    id: String(t.id ?? t.topicId ?? t.topic_id ?? t.tid ?? t._id ?? `${subjectId ?? ""}-t${index}`),
    name: String(t.name ?? t.title ?? t.topicName ?? t.topic_name ?? t.chapterName ?? `Chapter ${index + 1}`),
    lectureCount: t.lectureCount ?? t.lecture_count ?? t.lectures ?? t.videoCount ?? undefined,
    order: t.order ?? t.index ?? t.sort ?? t.position ?? index,
  };
}

// ---------------------------------------------------------------------------
// Vidcloud API — ultra-advanced batch content fetcher
// ---------------------------------------------------------------------------

/**
 * Fetch the full content tree for a batch from the VIDCLOUD API.
 *
 * ULTRA-ADVANCED approach:
 *   1. Tries MANY endpoint patterns for the batch details endpoint.
 *   2. Deeply normalises the response to extract subjects, topics, lectures.
 *   3. If the batch endpoint only returns subjects (no nested topics/lectures),
 *      performs multi-stage fetching: subjects → topics per subject → lectures per topic.
 *
 * Returns null on any failure (caller falls back to PiMaxer or sample).
 */
export async function fetchVidcloudBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // ---- Stage 1: Try MANY batch endpoint patterns (derived from SPA routes) ----
  // The vidcloud SPA uses #BatchDetails/batch/{id} — the API likely mirrors this.
  const batchEndpoints = [
    `${VIDCLOUD_API_BASE}/batch/${batchId}`,
    `${VIDCLOUD_API_BASE}/batches/${batchId}`,
    `${VIDCLOUD_API_BASE}/batch?id=${batchId}`,
    `${VIDCLOUD_API_BASE}/_batch/${batchId}`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/details`,
    `${VIDCLOUD_API_BASE}/batches/${batchId}/details`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subjects`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/content`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/all`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/lessons`,
    `${VIDCLOUD_API_BASE}/batches/${batchId}/subjects`,
    `${VIDCLOUD_API_BASE}/batch?batch_id=${batchId}`,
    `${VIDCLOUD_API_BASE}/batches?id=${batchId}`,
    `${VIDCLOUD_API_BASE}/_batches/${batchId}`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/data`,
    // PHP endpoint patterns (vidcloud uses PHP).
    `${VIDCLOUD_API_BASE}/batch_details.php?id=${batchId}`,
    `${VIDCLOUD_API_BASE}/api.php?action=batch&id=${batchId}`,
    `${VIDCLOUD_API_BASE}/get_batch.php?id=${batchId}`,
    `${VIDCLOUD_API_BASE}/batch.php?id=${batchId}`,
    `${VIDCLOUD_API_BASE}/includes/api.php?action=batch&id=${batchId}`,
    `${VIDCLOUD_API_BASE}/ajax.php?action=batch&id=${batchId}`,
    `${VIDCLOUD_API_BASE}/functions.php?action=batch&id=${batchId}`,
    `${VIDCLOUD_API_BASE}/admin-ajax.php?action=batch&id=${batchId}`,
    `${VIDCLOUD_API_BASE}/api/v1/batch/${batchId}`,
    `${VIDCLOUD_API_BASE}/api/v2/batch/${batchId}`,
    // Root-level (no /api/ prefix — the API might not be under /api/).
    `${VIDCLOUD_ROOT_BASE}/batch/${batchId}`,
    `${VIDCLOUD_ROOT_BASE}/batches/${batchId}`,
    `${VIDCLOUD_ROOT_BASE}/batch.php?id=${batchId}`,
    `${VIDCLOUD_ROOT_BASE}/batch_details.php?id=${batchId}`,
    `${VIDCLOUD_ROOT_BASE}/api.php?action=batch&id=${batchId}`,
  ];

  let rawData: any = null;
  for (const url of batchEndpoints) {
    try {
      const raw = await fetchJson<any>(url, 8000);
      if (raw && !isEmptyResponse(raw)) {
        rawData = raw;
        break;
      }
    } catch {
      // Try next endpoint pattern.
    }
  }
  if (!rawData) return null;

  // ---- Stage 2: Extract subjects from the response -----------------------
  const rawSubjects: any[] | null = findSubjectsArray(rawData);
  if (!rawSubjects || rawSubjects.length === 0) return null;

  const subjects: ApiSubject[] = rawSubjects
    .map((s) => normalizeSubject(s))
    .filter((s) => s.id);
  if (subjects.length === 0) return null;

  // ---- Stage 3: Extract topics and lectures from the response -----------
  const topics: Record<string, ApiTopic[]> = {};
  const lectures: Record<string, ApiLecture[]> = {};

  for (const subj of subjects) {
    // Find the raw subject object to extract its topics.
    const rawSubj = rawSubjects.find(
      (s) => String(s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? s._id) === subj.id
    ) ?? rawSubjects[subjects.indexOf(subj)];

    const rawTopics: any[] = findTopicsArray(rawSubj);
    const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subj.id));
    if (ts.length > 0) topics[subj.id] = ts;

    for (const t of ts) {
      // Find the raw topic object to extract its lectures.
      const rawTopic = rawTopics.find(
        (rt) => String(rt.id ?? rt.topicId ?? rt.topic_id ?? rt.tid ?? rt._id) === t.id
      );
      const rawLectures: any[] = findLecturesArray(rawTopic);
      const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l)).filter((l) => l.id);
      if (ls.length > 0) lectures[`${subj.id}__${t.id}`] = ls;
    }
  }

  // If the batch endpoint didn't include topics/lectures, do multi-stage fetch.
  if (Object.keys(topics).length === 0) {
    const multiStage = await fetchVidcloudMultiStage(batchId, subjects);
    if (multiStage) {
      if (Object.keys(multiStage.topics).length > 0) {
        Object.assign(topics, multiStage.topics);
        Object.assign(lectures, multiStage.lectures);
      }
    }
  }

  return { subjects, topics, lectures };
}

/**
 * Multi-stage fetch: fetch topics per subject, then lectures per topic.
 * Used when the batch endpoint only returns the subject list without
 * the full nested tree.
 */
async function fetchVidcloudMultiStage(
  batchId: string,
  subjects: ApiSubject[]
): Promise<{ topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  const topics: Record<string, ApiTopic[]> = {};
  const lectures: Record<string, ApiLecture[]> = {};

  for (const subj of subjects) {
    // Try topic endpoints for this subject (derived from #lessons route).
    const topicEndpoints = [
      `${VIDCLOUD_API_BASE}/subject/${subj.id}/topics`,
      `${VIDCLOUD_API_BASE}/subjects/${subj.id}/topics`,
      `${VIDCLOUD_API_BASE}/subject/${subj.id}`,
      `${VIDCLOUD_API_BASE}/subjects/${subj.id}`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/topics`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/chapters`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subjects/${subj.id}/topics`,
      `${VIDCLOUD_API_BASE}/subject/${subj.id}/lessons`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/lessons`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}`,
      // PHP endpoint patterns.
      `${VIDCLOUD_API_BASE}/subject_topics.php?id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/api.php?action=subject&id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/get_subject.php?id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/subject.php?id=${subj.id}`,
      // Root-level patterns.
      `${VIDCLOUD_ROOT_BASE}/subject/${subj.id}/topics`,
      `${VIDCLOUD_ROOT_BASE}/subject/${subj.id}`,
      `${VIDCLOUD_ROOT_BASE}/subject_topics.php?id=${subj.id}`,
      `${VIDCLOUD_ROOT_BASE}/api.php?action=subject&id=${subj.id}`,
    ];

    let rawData: any = null;
    for (const url of topicEndpoints) {
      try {
        const raw = await fetchJson<any>(url, 8000);
        if (raw && !isEmptyResponse(raw)) {
          rawData = raw;
          break;
        }
      } catch {
        // Try next endpoint.
      }
    }
    if (!rawData) continue;

    const rawTopics: any[] = findTopicsArray(rawData);
    if (!rawTopics || rawTopics.length === 0) continue;

    const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subj.id));
    topics[subj.id] = ts;

    for (const t of ts) {
      // Try lecture endpoints for this topic (derived from #content route).
      const lectureEndpoints = [
        `${VIDCLOUD_API_BASE}/topic/${t.id}/lectures`,
        `${VIDCLOUD_API_BASE}/topics/${t.id}/lectures`,
        `${VIDCLOUD_API_BASE}/topic/${t.id}/videos`,
        `${VIDCLOUD_API_BASE}/topic/${t.id}`,
        `${VIDCLOUD_API_BASE}/topics/${t.id}`,
        `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/topic/${t.id}/lectures`,
        `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/topic/${t.id}/videos`,
        `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/content?tag=${encodeURIComponent(t.id)}`,
        `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subj.id}/content?topicId=${encodeURIComponent(t.id)}`,
        `${VIDCLOUD_API_BASE}/subject/${subj.id}/topic/${t.id}/lectures`,
        `${VIDCLOUD_API_BASE}/subject/${subj.id}/topic/${t.id}/videos`,
        `${VIDCLOUD_API_BASE}/subject/${subj.id}/content?tag=${encodeURIComponent(t.id)}`,
        // PHP endpoint patterns.
        `${VIDCLOUD_API_BASE}/topic_content.php?id=${t.id}`,
        `${VIDCLOUD_API_BASE}/api.php?action=topic&id=${t.id}`,
        `${VIDCLOUD_API_BASE}/get_topic.php?id=${t.id}`,
        `${VIDCLOUD_API_BASE}/topic.php?id=${t.id}`,
        // Root-level patterns.
        `${VIDCLOUD_ROOT_BASE}/topic/${t.id}/lectures`,
        `${VIDCLOUD_ROOT_BASE}/topic/${t.id}`,
        `${VIDCLOUD_ROOT_BASE}/topic_content.php?id=${t.id}`,
        `${VIDCLOUD_ROOT_BASE}/api.php?action=topic&id=${t.id}`,
      ];

      let rawLectures: any[] = [];
      for (const url of lectureEndpoints) {
        try {
          const raw = await fetchJson<any>(url, 8000);
          if (raw && !isEmptyResponse(raw)) {
            const found = findLecturesArray(raw);
            if (found && found.length > 0) {
              rawLectures = found;
              break;
            }
          }
        } catch {
          // Try next endpoint.
        }
      }

      const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l)).filter((l) => l.id);
      if (ls.length > 0) lectures[`${subj.id}__${t.id}`] = ls;
    }
  }

  if (Object.keys(topics).length === 0) return null;
  return { topics, lectures };
}

/**
 * Fetch the full content tree (topics + lectures) for a single subject
 * from the vidcloud API. Uses multi-stage fetching: subject → topics → lectures.
 * Returns null on failure.
 */
export async function fetchVidcloudSubjectContent(
  batchId: string,
  subjectId: string
): Promise<{ topics: ApiTopic[]; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // Fetch topics for this subject (derived from #lessons route).
  const topicEndpoints = [
    `${VIDCLOUD_API_BASE}/subject/${subjectId}/topics`,
    `${VIDCLOUD_API_BASE}/subjects/${subjectId}/topics`,
    `${VIDCLOUD_API_BASE}/subject/${subjectId}`,
    `${VIDCLOUD_API_BASE}/subjects/${subjectId}`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/topics`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/chapters`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subjects/${subjectId}/topics`,
    `${VIDCLOUD_API_BASE}/subject/${subjectId}/lessons`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/lessons`,
    `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}`,
    // PHP endpoint patterns.
    `${VIDCLOUD_API_BASE}/subject_topics.php?id=${subjectId}`,
    `${VIDCLOUD_API_BASE}/api.php?action=subject&id=${subjectId}`,
    `${VIDCLOUD_API_BASE}/get_subject.php?id=${subjectId}`,
    `${VIDCLOUD_API_BASE}/subject.php?id=${subjectId}`,
  ];

  let rawData: any = null;
  for (const url of topicEndpoints) {
    try {
      const raw = await fetchJson<any>(url, 8000);
      if (raw && !isEmptyResponse(raw)) {
        rawData = raw;
        break;
      }
    } catch {
      // Try next endpoint.
    }
  }
  if (!rawData) return null;

  const rawTopics: any[] = findTopicsArray(rawData);
  if (!rawTopics || rawTopics.length === 0) return null;

  const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subjectId));
  const lectures: Record<string, ApiLecture[]> = {};

  for (const t of ts) {
    const lectureEndpoints = [
      `${VIDCLOUD_API_BASE}/topic/${t.id}/lectures`,
      `${VIDCLOUD_API_BASE}/topics/${t.id}/lectures`,
      `${VIDCLOUD_API_BASE}/topic/${t.id}/videos`,
      `${VIDCLOUD_API_BASE}/topic/${t.id}`,
      `${VIDCLOUD_API_BASE}/topics/${t.id}`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/topic/${t.id}/lectures`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/topic/${t.id}/videos`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/content?tag=${encodeURIComponent(t.id)}`,
      `${VIDCLOUD_API_BASE}/batch/${batchId}/subject/${subjectId}/content?topicId=${encodeURIComponent(t.id)}`,
      `${VIDCLOUD_API_BASE}/subject/${subjectId}/topic/${t.id}/lectures`,
      `${VIDCLOUD_API_BASE}/subject/${subjectId}/topic/${t.id}/videos`,
      `${VIDCLOUD_API_BASE}/subject/${subjectId}/content?tag=${encodeURIComponent(t.id)}`,
      // PHP endpoint patterns.
      `${VIDCLOUD_API_BASE}/topic_content.php?id=${t.id}`,
      `${VIDCLOUD_API_BASE}/api.php?action=topic&id=${t.id}`,
      `${VIDCLOUD_API_BASE}/get_topic.php?id=${t.id}`,
      `${VIDCLOUD_API_BASE}/topic.php?id=${t.id}`,
    ];

    let rawLectures: any[] = [];
    for (const url of lectureEndpoints) {
      try {
        const raw = await fetchJson<any>(url, 8000);
        if (raw && !isEmptyResponse(raw)) {
          const found = findLecturesArray(raw);
          if (found && found.length > 0) {
            rawLectures = found;
            break;
          }
        }
      } catch {
        // Try next endpoint.
      }
    }

    const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l)).filter((l) => l.id);
    if (ls.length > 0) lectures[`${subjectId}__${t.id}`] = ls;
  }

  return { topics: ts, lectures };
}

// ---------------------------------------------------------------------------
// PiMaxer API — fallback content fetchers
// ---------------------------------------------------------------------------

/** Fetch the subjects list for a batch from PiMaxer. */
export async function fetchBatchSubjects(batchId: string): Promise<ApiSubject[] | null> {
  if (!getLiveEnabled()) return null;
  try {
    const base = getApiBase();
    const url = `${base}/batches/${batchId}/details`;
    const data = await fetchJson<any>(url);
    const arr: any[] = Array.isArray(data) ? data : data?.subjects ?? data?.data ?? [];
    return arr.map((s) => normalizeSubject(s)).filter((s) => s.id);
  } catch {
    return null;
  }
}

/** Fetch the chapter/topic tree for a subject within a batch (PiMaxer). */
export async function fetchSubjectTopics(
  batchId: string,
  subjectId: string
): Promise<ApiTopic[] | null> {
  if (!getLiveEnabled()) return null;
  try {
    const base = getApiBase();
    const url = `${base}/batches/${batchId}/subject/${subjectId}/topics`;
    const data = await fetchJson<any>(url);
    const arr: any[] = Array.isArray(data)
      ? data
      : data?.topics ?? data?.data ?? data?.chapters ?? [];
    return arr.map((t, i) => normalizeTopic(t, i, subjectId));
  } catch {
    return null;
  }
}

/** Fetch the lecture list for a chapter/topic within a subject (PiMaxer). */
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
    return arr.map((l) => normalizeLecture(l)).filter((l) => l.id);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Combined fetcher
// ---------------------------------------------------------------------------

/**
 * Fetch the full content tree for a batch: subjects → chapters → lectures.
 * Tries the vidcloud API first (PRIMARY — has direct video URLs), then
 * falls back to the PiMaxer API. Returns null if both fail.
 */
export async function fetchFullBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // Try vidcloud API first — PRIMARY source with direct video stream URLs.
  const vidcloudContent = await fetchVidcloudBatchContent(batchId);
  if (vidcloudContent && vidcloudContent.subjects.length > 0) {
    return vidcloudContent;
  }

  // Fall back to PiMaxer API.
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

/** Quick health check — returns true if either API is reachable. */
export async function isApiOnline(): Promise<boolean> {
  if (!getLiveEnabled()) return false;

  // Check vidcloud API first (primary source).
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`${VIDCLOUD_API_BASE}/_token`, {
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
      if (res.status < 500) return true;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // vidcloud unreachable — try PiMaxer.
  }

  // Check PiMaxer API.
  try {
    const base = getApiBase();
    const url = `${base}/batches/000000000000000000000000/details`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      return res.status < 500;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}
