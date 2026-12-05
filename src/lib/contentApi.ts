// ---------------------------------------------------------------------------
// Ultra-advanced live content API client for the EduVibe clone.
//
// Fetches ALL real content (subjects → chapters → lectures) from the
// AryaVidya API (stream.aryavidya.cc), tried as the PRIMARY source, with
// vidcloud and PiMaxer as fallbacks.
//
//   1. AryaVidya API (stream.aryavidya.cc) — PRIMARY. Uses the XOR-encrypted
//      gateway (/arshya/index.php) with key "fgsbhv235793853rifjb" to break
//      the bot protection. Catalog endpoints:
//        /v3/batches/{B}/details                            → subjects
//        /v1/batches/{B}/subject/{S}/topics                 → topics (paged)
//        /batch-service/v3/batch-subject-schedules/{B}/subject/{S}/contents
//          ?tagId={T}                                       → lectures
//      Video resolution: play.php → challenge → PoW → POST → AES-256-CBC
//      decrypt → signed m3u8 URL. Accessed via the /api/aryavidya/* proxy.
//
//   2. Vidcloud API (https://vidcloud.eu.org/api/*) — FALLBACK. Returns
//      subjects → topics → lectures with DIRECT video stream URLs (video_url,
//      CloudFront DASH .mpd manifests) for native playback. Accessed via
//      the /api/vidcloud/* proxy which handles token generation and auth.
//
//   3. PiMaxer API (https://api.pimaxer.in/v2/*) — FALLBACK. Same content
//      tree but without direct video URLs.
//
// When all APIs are unavailable, every call falls back to deterministic
// sample generators in catalog.ts so the site stays fully functional.
//
// The AryaVidya fetcher is ULTRA-ROBUST: it deeply normalises arbitrary
// response shapes and performs multi-stage fetching (batch → subjects →
// topics → lectures) when the batch endpoint doesn't include the full tree.
//
// All requests go through same-origin proxy paths served by the Cloudflare
// Worker (src/worker.ts): /api/aryavidya/*, /api/vidcloud/*, /api/pimaxer/*.
// ---------------------------------------------------------------------------

const DEFAULT_API_BASE = "/api/pimaxer";
const VIDCLOUD_API_BASE = "/api/vidcloud";
const VIDCLOUD_ROOT_BASE = "/api/vidcloud/_root";
const ARYAVIDYA_API_BASE = "/api/aryavidya";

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

  // ---- Video player metadata (from the AryaVidya player URL contract) ----
  // The video resolve endpoint returns:
  //   video_id, batch_id, subject_id, topic_id, title, poster, is_live,
  //   stream_url (signed m3u8), urlType
  // Lectures from the catalog contain videoDetails.findKey (the video_id).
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
  // vidcloud player fields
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
  poster?: string;
  is_live?: boolean;
  schedule_id?: string;
  findKey?: string;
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
      throw new Error(`Non-JSON response from ${url} (content-type: ${res.headers.get("content-type") ?? "unknown"})`);
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch a raw response from the AryaVidya proxy with debug info.
 * Used for diagnostics — not for normal content fetching.
 */
export async function fetchAryaVidyaDiagnostics(): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(`${ARYAVIDYA_API_BASE}/_diagnose`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Diagnostics HTTP ${res.status}`);
    return (await res.json()) as Record<string, any>;
  } catch (err: any) {
    return { error: err?.message ?? "Diagnostics fetch failed" };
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

  if (Array.isArray(obj)) {
    if (obj.length > 0 && obj[0] && (obj[0].subjects || obj[0].name || obj[0].title || obj[0].id)) {
      const looksLikeSubject = obj[0].topics ?? obj[0].chapters ?? obj[0].name ?? obj[0].title;
      if (looksLikeSubject) return obj;
    }
    for (const item of obj) {
      const found = findSubjectsArray(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const subjectKeys = ["subjects", "subjects_list", "subjectList", "subject_list", "subj"];
  for (const key of subjectKeys) {
    if (Array.isArray(obj[key]) && obj[key].length > 0) return obj[key];
  }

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
  for (const key of Object.keys(subject)) {
    const val = subject[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const found = findTopicsArray(val, depth + 1);
      if (found.length > 0) return found;
    }
    if (Array.isArray(val)) {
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
    "schedules", "schedule",
  ];
  for (const key of lectureKeys) {
    if (Array.isArray(topic[key]) && topic[key].length > 0) return topic[key];
  }
  for (const key of Object.keys(topic)) {
    const val = topic[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const found = findLecturesArray(val, depth + 1);
      if (found.length > 0) return found;
    }
    if (Array.isArray(val) && val.length > 0 && val[0]) {
      const item = val[0];
      if (item.video_url || item.video_name || item.title || item.name || item.duration || item.lecture_title || item.videoDetails) {
        return val;
      }
    }
  }
  return [];
}

/** Recursively find videoDetails.findKey entries in a lecture node. */
function extractFindKey(node: any, out: { findKey: string; name: string }): boolean {
  if (!node) return false;
  if (Array.isArray(node)) {
    for (const v of node) if (extractFindKey(v, out)) return true;
    return false;
  }
  if (typeof node === "object") {
    const vd = node.videoDetails;
    if (vd && typeof vd === "object" && vd.findKey) {
      out.findKey = vd.findKey;
      out.name = (vd.name ?? node.topic ?? "") as string;
      return true;
    }
    for (const v of Object.values(node)) {
      if (extractFindKey(v, out)) return true;
    }
  }
  return false;
}

/** Check if a response object is effectively empty. */
function isEmptyResponse(data: any): boolean {
  if (!data) return true;
  if (Array.isArray(data)) return data.length === 0;
  if (Array.isArray(data.subjects) || Array.isArray(data.topics) || Array.isArray(data.lectures)) {
    return data.subjects?.length === 0 && data.topics?.length === 0 && data.lectures?.length === 0;
  }
  return findSubjectsArray(data) === null;
}

/** Normalize a raw lecture object to ApiLecture — handles many field name variants. */
function normalizeLecture(l: any, subjectId?: string, topicId?: string): ApiLecture {
  if (!l) return { id: "", title: "Lecture", duration: "", contentType: "video" };

  // Extract findKey (AryaVidya-specific) if present.
  const findKeyOut = { findKey: "", name: "" };
  extractFindKey(l, findKeyOut);

  const ct = String(
    l.contentType ?? l.content_type ?? l.type ?? l.lectureType ?? l.lecture_type ??
    l.videoType ?? l.video_type ?? "video"
  ).toLowerCase();
  let type: ApiLecture["contentType"] = "video";
  if (ct.includes("note") || ct === "pdf") type = "notes";
  else if (ct.includes("dpp") || ct.includes("note")) type = "dpp";
  else if (ct.includes("test") || ct.includes("exam") || ct.includes("quiz")) type = "test";

  // Prefer findKey as the video ID (AryaVidya's video ID format).
  const videoId = String(
    findKeyOut.findKey ||
    (l.id ?? l.lectureId ?? l.lecture_id ?? l.videoId ?? l.video_id ??
      l.videoID ?? l._id ?? l.video?.id ?? l.childId ?? l.child_id ?? "")
  );

  return {
    id: videoId,
    title: String(
      findKeyOut.name ||
      (l.title ?? l.name ?? l.lectureTitle ?? l.lecture_title ??
        l.video_name ?? l.videoName ?? l.video?.name ?? l.video?.title ?? "Lecture")
    ),
    duration: String(
      l.duration ?? l.time ?? l.durationText ?? l.duration_text ??
      l.videoDuration ?? l.video?.duration ?? ""
    ),
    contentType: type,
    isDone: Boolean(l.isDone ?? l.done ?? l.completed ?? l.is_done ?? l.watched ?? false),

    batch_id: l.batch_id ?? l.batchId ?? l.batchID ?? l.bid ?? undefined,
    program_id: l.program_id ?? l.programId ?? l.programID ?? undefined,
    subjectId: l.subjectId ?? l.subject_id ?? l.subjectID ?? l.sid ?? l.subject?.id ?? subjectId,
    topicId: l.topicId ?? l.topic_id ?? l.topicID ?? l.tid ?? l.topic?.id ?? topicId,
    videoId: videoId || undefined,
    typeId: l.typeId ?? l.type_id ?? l.typeID ?? l.type?.id ?? undefined,
    video_url: l.video_url ?? l.videoUrl ?? l.videoURL ?? l.video?.url ?? l.url ?? l.stream_url ?? l.streamUrl ?? undefined,
    video_name: l.video_name ?? l.videoName ?? l.video?.name ?? l.video?.title ?? undefined,
    video_img: l.video_img ?? l.videoImg ?? l.video?.img ?? l.video?.image ?? l.video?.thumbnail ?? undefined,
    video_type: l.video_type ?? l.videoType ?? l.video?.type ?? undefined,
    play_type: l.play_type ?? l.playType ?? undefined,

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
    poster: l.poster ?? l.thumbnail ?? l.image ?? l.video_img ?? undefined,
    is_live: l.is_live ?? l.isLive ?? undefined,
    schedule_id: l._id ?? l.scheduleId ?? l.schedule_id ?? undefined,
    findKey: findKeyOut.findKey || undefined,
  };
}

/** Normalize a raw subject to ApiSubject. */
function normalizeSubject(s: any): ApiSubject {
  return {
    id: String(s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? s._id ?? ""),
    name: String(s.name ?? s.subject ?? s.title ?? s.subjectName ?? s.subject_name ?? "Subject"),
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
// AryaVidya API — ultra-advanced batch content fetcher
// ---------------------------------------------------------------------------

/**
 * Fetch the full content tree for a batch from the ARYAVIDYA API.
 *
 * Uses the XOR-encrypted gateway to break the bot protection.
 *   1. Fetch batch details → subjects.
 *   2. Fetch topics per subject (paged).
 *   3. Fetch lectures per topic (paged).
 *   4. Deeply normalise the response to extract subjects, topics, lectures.
 *
 * Returns null on any failure (caller falls back to vidcloud or PiMaxer).
 */
export async function fetchAryaVidyaBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // ---- Stage 1: Fetch batch details → subjects ----
  let rawData: any = null;
  try {
    rawData = await fetchJson<any>(`${ARYAVIDYA_API_BASE}/batch/${batchId}`, 15000);
  } catch {
    return null;
  }
  if (!rawData || isEmptyResponse(rawData)) return null;

  const rawSubjects: any[] | null = findSubjectsArray(rawData);
  if (!rawSubjects || rawSubjects.length === 0) return null;

  const subjects: ApiSubject[] = rawSubjects
    .map((s) => normalizeSubject(s))
    .filter((s) => s.id);
  if (subjects.length === 0) return null;

  // ---- Stage 2: Fetch topics per subject ----
  const topics: Record<string, ApiTopic[]> = {};
  const lectures: Record<string, ApiLecture[]> = {};

  for (const subj of subjects) {
    // Try to find topics embedded in the batch response.
    const rawSubj = rawSubjects.find(
      (s) => String(s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? s._id) === subj.id
    ) ?? rawSubjects[subjects.indexOf(subj)];

    const rawTopics: any[] = findTopicsArray(rawSubj);
    const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subj.id));

    // If topics weren't in the batch response, fetch them via the gateway.
    if (ts.length === 0) {
      const fetchedTopics = await fetchAryaVidyaTopics(batchId, subj.id);
      if (fetchedTopics) {
        ts.push(...fetchedTopics);
      }
    }

    if (ts.length > 0) topics[subj.id] = ts;

    for (const t of ts) {
      // Try to find lectures embedded in the batch/topic response.
      let rawLectures: any[] = [];
      if (rawTopics.length > 0) {
        const rawTopic = rawTopics.find(
          (rt) => String(rt.id ?? rt.topicId ?? rt.topic_id ?? rt.tid ?? rt._id) === t.id
        );
        rawLectures = findLecturesArray(rawTopic);
      }

      if (rawLectures.length === 0) {
        // Fetch lectures via the gateway.
        const fetchedLectures = await fetchAryaVidyaLectures(batchId, subj.id, t.id);
        if (fetchedLectures) rawLectures = fetchedLectures;
      }

      const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l, subj.id, t.id)).filter((l) => l.id);
      if (ls.length > 0) lectures[`${subj.id}__${t.id}`] = ls;
    }
  }

  return { subjects, topics, lectures };
}

/** Fetch topics for a subject from the AryaVidya gateway. */
async function fetchAryaVidyaTopics(batchId: string, subjectId: string): Promise<ApiTopic[] | null> {
  try {
    const raw = await fetchJson<any>(`${ARYAVIDYA_API_BASE}/subject/${batchId}/${subjectId}/topics`, 15000);
    if (!raw || isEmptyResponse(raw)) return null;

    let arr: any[];
    if (Array.isArray(raw)) arr = raw;
    else if (Array.isArray(raw.topics)) arr = raw.topics;
    else if (Array.isArray(raw.data)) arr = raw.data;
    else return null;

    if (arr.length === 0) return null;
    return arr.map((t, i) => normalizeTopic(t, i, subjectId));
  } catch {
    return null;
  }
}

/** Fetch lectures for a topic from the AryaVidya gateway. */
async function fetchAryaVidyaLectures(batchId: string, subjectId: string, topicId: string): Promise<any[] | null> {
  try {
    const raw = await fetchJson<any>(
      `${ARYAVIDYA_API_BASE}/subject/${batchId}/${subjectId}/topic/${topicId}/lectures`,
      15000
    );
    if (!raw || isEmptyResponse(raw)) return null;

    let arr: any[];
    if (Array.isArray(raw)) arr = raw;
    else if (Array.isArray(raw.lectures)) arr = raw.lectures;
    else if (Array.isArray(raw.data)) arr = raw.data;
    else return null;

    return arr;
  } catch {
    return null;
  }
}

/**
 * Fetch the full content tree (topics + lectures) for a single subject
 * from the AryaVidya API. Uses multi-stage fetching: subject → topics → lectures.
 * Returns null on failure.
 */
export async function fetchAryaVidyaSubjectContent(
  batchId: string,
  subjectId: string
): Promise<{ topics: ApiTopic[]; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  const ts = await fetchAryaVidyaTopics(batchId, subjectId);
  if (!ts || ts.length === 0) return null;

  const lectures: Record<string, ApiLecture[]> = {};
  for (const t of ts) {
    const rawLectures = await fetchAryaVidyaLectures(batchId, subjectId, t.id);
    if (rawLectures) {
      const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l, subjectId, t.id)).filter((l) => l.id);
      if (ls.length > 0) lectures[`${subjectId}__${t.id}`] = ls;
    }
  }

  return { topics: ts, lectures };
}

// ---------------------------------------------------------------------------
// Vidcloud API — fallback batch content fetcher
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
    // Root-level (no /api/ prefix).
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
    const rawSubj = rawSubjects.find(
      (s) => String(s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? s._id) === subj.id
    ) ?? rawSubjects[subjects.indexOf(subj)];

    const rawTopics: any[] = findTopicsArray(rawSubj);
    const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subj.id));
    if (ts.length > 0) topics[subj.id] = ts;

    for (const t of ts) {
      const rawTopic = rawTopics.find(
        (rt) => String(rt.id ?? rt.topicId ?? rt.topic_id ?? rt.tid ?? rt._id) === t.id
      );
      const rawLectures: any[] = findLecturesArray(rawTopic);
      const ls: ApiLecture[] = rawLectures.map((l) => normalizeLecture(l)).filter((l) => l.id);
      if (ls.length > 0) lectures[`${subj.id}__${t.id}`] = ls;
    }
  }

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
      `${VIDCLOUD_API_BASE}/subject_topics.php?id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/api.php?action=subject&id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/get_subject.php?id=${subj.id}`,
      `${VIDCLOUD_API_BASE}/subject.php?id=${subj.id}`,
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
        `${VIDCLOUD_API_BASE}/topic_content.php?id=${t.id}`,
        `${VIDCLOUD_API_BASE}/api.php?action=topic&id=${t.id}`,
        `${VIDCLOUD_API_BASE}/get_topic.php?id=${t.id}`,
        `${VIDCLOUD_API_BASE}/topic.php?id=${t.id}`,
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
// AryaVidya video resolve
// ---------------------------------------------------------------------------

/**
 * Resolve an AryaVidya video to a signed m3u8 URL.
 * Uses the full challenge-solving chain: play.php → _pw_sec_chk cookie →
 * PoW → POST /api/video-url-details.php → AES-256-CBC decrypt.
 * Returns the resolved stream info or null on failure.
 */
export async function resolveAryaVidyaVideo(
  videoId: string,
  batchId: string
): Promise<{ stream_url: string; title: string; poster: string; is_live: boolean } | null> {
  if (!getLiveEnabled()) return null;
  try {
    const url = `${ARYAVIDYA_API_BASE}/resolve?video_id=${encodeURIComponent(videoId)}&batch_id=${encodeURIComponent(batchId)}`;
    const data = await fetchJson<any>(url, 15000);
    if (data?.ok && data?.stream_url) {
      return {
        stream_url: data.stream_url,
        title: data.title ?? "",
        poster: data.poster ?? "",
        is_live: data.is_live ?? false,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Proxy an AryaVidya HLS stream for playback.
 * Returns a same-origin URL that proxies the signed m3u8 through the Worker.
 */
export function buildAryaVidyaStreamUrl(streamUrl: string): string {
  return `${ARYAVIDYA_API_BASE}/stream?u=${encodeURIComponent(streamUrl)}`;
}

// ---------------------------------------------------------------------------
// Combined fetcher
// ---------------------------------------------------------------------------

/**
 * Fetch the full content tree for a batch: subjects → chapters → lectures.
 * Tries AryaVidya API first (PRIMARY — XOR gateway, breaks bot protection),
 * then vidcloud (FALLBACK), then PiMaxer (FALLBACK).
 * Returns null if all sources fail.
 */
export async function fetchFullBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // Try AryaVidya API first — PRIMARY source with the XOR gateway.
  const aryavidyaContent = await fetchAryaVidyaBatchContent(batchId);
  if (aryavidyaContent && aryavidyaContent.subjects.length > 0) {
    return aryavidyaContent;
  }

  // Fall back to vidcloud API.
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

/** Quick health check — returns true if any API is reachable. */
export async function isApiOnline(): Promise<boolean> {
  if (!getLiveEnabled()) return false;

  // Check AryaVidya API first (primary source).
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`${ARYAVIDYA_API_BASE}/batch/test-health-check`, {
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
      if (res.status < 500) return true;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // AryaVidya unreachable — try vidcloud.
  }

  // Check vidcloud API.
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
