// ---------------------------------------------------------------------------
// Ultra-advanced live content API client for the EduVibe clone.
//
// Fetches ALL real content (subjects → chapters → lectures) from the
// AryaVidya API (stream.aryavidya.cc) — the SOLE content source.
// Vidcloud has been fully removed.
//
// AryaVidya API (stream.aryavidya.cc) uses an XOR-encrypted gateway
// (/arshya/index.php) with key "fgsbhv235793853rifjb" to break the bot
// protection. Catalog endpoints:
//   /v3/batches/{B}/details                            → subjects
//   /v1/batches/{B}/subject/{S}/topics                 → topics (paged)
//   /batch-service/v3/batch-subject-schedules/{B}/subject/{S}/contents
//     ?tagId={T}                                       → lectures
// Video resolution: play.php → challenge → PoW → POST → AES-256-CBC
// decrypt → signed m3u8 URL. Accessed via the /api/aryavidya/* proxy.
//
// The AryaVidya fetcher is ULTRA-ROBUST: it deeply normalises arbitrary
// response shapes and performs multi-stage fetching (batch → subjects →
// topics → lectures) when the batch endpoint doesn't include the full tree.
//
// All requests go through same-origin proxy paths served by the Cloudflare
// Worker (src/worker.ts): /api/aryavidya/*.
// ---------------------------------------------------------------------------

const DEFAULT_API_BASE = "/api/pimaxer";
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
  // AryaVidya player fields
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

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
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

  // AryaVidya wraps lectures as { type, _id, data: {...} }. Unwrap data.
  const d = l.data && typeof l.data === "object" ? l.data : l;

  // Extract findKey (AryaVidya-specific) if present.
  const findKeyOut = { findKey: "", name: "" };
  extractFindKey(l, findKeyOut);

  const ct = String(
    d.contentType ?? d.content_type ?? d.type ?? l.type ?? d.lectureType ?? d.lecture_type ??
    d.videoType ?? d.video_type ?? "LECTURE"
  ).toLowerCase();
  let type: ApiLecture["contentType"] = "video";
  if (ct.includes("note") || ct === "pdf") type = "notes";
  else if (ct.includes("dpp") || ct.includes("note")) type = "dpp";
  else if (ct.includes("test") || ct.includes("exam") || ct.includes("quiz")) type = "test";

  // Prefer findKey as the video ID (AryaVidya's video ID format).
  const videoId = String(
    findKeyOut.findKey ||
    (d._id ?? d.id ?? d.lectureId ?? d.lecture_id ?? d.videoId ?? d.video_id ??
      d.videoID ?? l._id ?? d.video?.id ?? d.childId ?? d.child_id ?? "")
  );

  return {
    id: videoId,
    title: String(
      (d.topic ?? findKeyOut.name) ||
      (d.title ?? d.name ?? d.lectureTitle ?? d.lecture_title ??
        d.video_name ?? d.videoName ?? d.video?.name ?? d.video?.title ?? "Lecture")
    ),
    duration: String(
      d.videoDetails?.duration ?? d.duration ?? d.time ?? d.durationText ?? d.duration_text ??
      d.videoDuration ?? d.video?.duration ?? ""
    ),
    contentType: type,
    isDone: Boolean(d.isDone ?? d.done ?? d.completed ?? d.is_done ?? d.watched ?? false),

    batch_id: d.batch_id ?? d.batchId ?? d.batchID ?? d.bid ?? l.batch_id ?? undefined,
    program_id: d.program_id ?? d.programId ?? d.programID ?? undefined,
    subjectId: d.batchSubjectId ?? d.subjectId ?? d.subject_id ?? d.subjectID ?? d.sid ?? d.subject?.id ?? subjectId,
    topicId: d.topicId ?? d.topic_id ?? d.topicID ?? d.tid ?? d.topic?.id ?? topicId,
    videoId: videoId || undefined,
    typeId: d.typeId ?? d.type_id ?? d.typeID ?? d.type?.id ?? undefined,
    video_url: d.videoDetails?.videoUrl ?? d.video_url ?? d.videoUrl ?? d.videoURL ?? d.video?.url ?? d.url ?? d.stream_url ?? d.streamUrl ?? undefined,
    video_name: d.videoDetails?.name ?? d.video_name ?? d.videoName ?? d.video?.name ?? d.video?.title ?? undefined,
    video_img: d.videoDetails?.image ?? d.video_img ?? d.videoImg ?? d.video?.img ?? d.video?.image ?? d.video?.thumbnail ?? undefined,
    video_type: d.video_type ?? d.videoType ?? d.video?.type ?? d.scheduleType ?? undefined,
    play_type: d.play_type ?? d.playType ?? d.scheduleType ?? undefined,

    subject_slug: l.subject_slug ?? l.subjectSlug ?? undefined,
    topic_slug: l.topic_slug ?? l.topicSlug ?? undefined,
    teacher: l.teacher ?? l.faculty ?? l.mentor ?? undefined,
    faculty_image: d.faculty_image ?? d.facultyImage ?? d.teacherImage ?? d.teacher?.image ?? undefined,
    image: d.videoDetails?.image ?? d.image ?? d.thumbnail ?? d.thumbnailImage ?? d.video_img ?? d.videoImg ?? undefined,
    urlType: d.urlType ?? d.url_type ?? d.scheduleType ?? undefined,
    lecture_type: d.lecture_type ?? d.lectureType ?? d.type ?? l.type ?? undefined,
    isLive: d.isLive ?? d.is_live ?? false,
    batch_name: d.batchName ?? d.batch_name ?? undefined,
    subject: d.subject?.name ?? d.subject ?? undefined,
    poster: d.videoDetails?.image ?? d.previewImageUrl ?? d.poster ?? d.thumbnail ?? d.image ?? d.video_img ?? undefined,
    is_live: d.is_live ?? d.isLive ?? false,
    schedule_id: d._id ?? l._id ?? d.scheduleId ?? d.schedule_id ?? undefined,
    findKey: findKeyOut.findKey || undefined,
  };
}

/** Normalize a raw subject to ApiSubject. */
function normalizeSubject(s: any): ApiSubject {
  return {
    id: String(s._id ?? s.id ?? s.subjectId ?? s.subject_id ?? s.sid ?? ""),
    name: String(s.subject ?? s.name ?? s.title ?? s.subjectName ?? s.subject_name ?? "Subject"),
    lectureCount: Number(s.lectureCount ?? s.lecture_count ?? s.lectures ?? s.totalLectures ?? 0),
    chapterCount: Number(s.chapterCount ?? s.chapter_count ?? s.chapters ?? s.topics ?? s.totalTopics ?? s.tagCount ?? 0),
    icon: s.icon ?? s.thumbnail ?? s.image ?? s.subjectIcon ?? undefined,
  };
}

/** Normalize a raw topic to ApiTopic. */
function normalizeTopic(t: any, index: number, subjectId?: string): ApiTopic {
  return {
    id: String(t._id ?? t.id ?? t.topicId ?? t.topic_id ?? t.tid ?? `${subjectId ?? ""}-t${index}`),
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
 * Returns null on any failure.
 */
export async function fetchAryaVidyaBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // ---- Stage 1: Fetch batch details → subjects ----
  let rawData: any = null;
  try {
    rawData = await fetchJson<any>(`${ARYAVIDYA_API_BASE}/batch/${batchId}`, 8000);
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

  // ---- Stage 2: Fetch topics for ALL subjects in parallel ----
  const topicResults = await Promise.all(
    subjects.map(async (subj) => {
      const rawSubj = rawSubjects.find(
        (s) => String(s._id ?? s.id ?? s.subjectId ?? s.subject_id ?? s.sid) === subj.id
      ) ?? rawSubjects[subjects.indexOf(subj)];

      const rawTopics: any[] = findTopicsArray(rawSubj);
      const ts: ApiTopic[] = rawTopics.map((t, i) => normalizeTopic(t, i, subj.id));

      if (ts.length === 0) {
        const fetchedTopics = await fetchAryaVidyaTopics(batchId, subj.id);
        if (fetchedTopics) ts.push(...fetchedTopics);
      }
      return { subjectId: subj.id, topics: ts };
    })
  );

  for (const tr of topicResults) {
    if (tr.topics.length > 0) topics[tr.subjectId] = tr.topics;
  }

  // ---- Stage 3: Fetch lectures for ALL topics across ALL subjects in parallel ----
  const allLectureTasks: Array<{ key: string; lectures: ApiLecture[] }> = [];
  await Promise.all(
    topicResults.map(async (tr) => {
      const subj = subjects.find((s) => s.id === tr.subjectId);
      const rawSubj = rawSubjects.find(
        (s) => String(s._id ?? s.id ?? s.subjectId ?? s.subject_id ?? s.sid) === tr.subjectId
      ) ?? rawSubjects[subjects.indexOf(subj!)];

      await Promise.all(
        tr.topics.map(async (t) => {
          let rawLectures: any[] = [];
          const rawTopics: any[] = findTopicsArray(rawSubj);
          if (rawTopics.length > 0) {
            const rawTopic = rawTopics.find(
              (rt) => String(rt._id ?? rt.id ?? rt.topicId ?? rt.topic_id ?? rt.tid) === t.id
            );
            rawLectures = findLecturesArray(rawTopic);
          }

          if (rawLectures.length === 0) {
            const fetchedLectures = await fetchAryaVidyaLectures(batchId, tr.subjectId, t.id);
            if (fetchedLectures) rawLectures = fetchedLectures;
          }

          const ls: ApiLecture[] = rawLectures
            .map((l) => normalizeLecture(l, tr.subjectId, t.id))
            .filter((l) => l.id);
          if (ls.length > 0) allLectureTasks.push({ key: `${tr.subjectId}__${t.id}`, lectures: ls });
        })
      );
    })
  );

  for (const task of allLectureTasks) {
    lectures[task.key] = task.lectures;
  }

  return { subjects, topics, lectures };
}

/** Fetch topics for a subject from the AryaVidya gateway. */
async function fetchAryaVidyaTopics(batchId: string, subjectId: string): Promise<ApiTopic[] | null> {
  try {
    const raw = await fetchJson<any>(`${ARYAVIDYA_API_BASE}/subject/${batchId}/${subjectId}/topics`, 8000);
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
      8000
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
// AryaVidya khazana (study materials)
// ---------------------------------------------------------------------------

export interface ApiKhazanaItem {
  id: string;
  title: string;
  type?: string;
  url?: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  description?: string;
  raw?: any;
}

/** Normalize a khazana item from various possible response shapes. */
function normalizeKhazanaItem(item: any, index: number): ApiKhazanaItem {
  const d = item && typeof item === "object" ? item : { title: String(item ?? `Material ${index + 1}`) };
  return {
    id: String(d._id ?? d.id ?? d.materialId ?? d.material_id ?? d.scheduleId ?? `khazana-${index}`),
    title: String(
      d.title ?? d.name ?? d.topic ?? d.materialName ?? d.material_name ??
      d.chapter ?? d.subject ?? `Material ${index + 1}`
    ),
    type: String(d.type ?? d.contentType ?? d.content_type ?? d.materialType ?? d.fileType ?? d.lectureType ?? "").toLowerCase(),
    url: d.url ?? d.downloadUrl ?? d.download_url ?? d.fileUrl ?? d.file_url ?? d.pdfUrl ?? d.pdf_url ?? d.videoUrl ?? d.video_url ?? d.resourceUrl ?? d.resource_url ?? undefined,
    subject: d.subject ?? d.subjectName ?? d.subject_name ?? undefined,
    chapter: d.chapter ?? d.chapterName ?? d.chapter_name ?? undefined,
    topic: d.topic ?? d.topicName ?? d.topic_name ?? undefined,
    description: d.description ?? d.desc ?? d.notes ?? d.summary ?? undefined,
    raw: d,
  };
}

/**
 * Fetch khazana (study materials) for a batch from the AryaVidya proxy.
 * Returns an empty array on any failure — never throws, so the UI can
 * always render the khazana tab without errors.
 */
export async function fetchAryaVidyaKhazana(batchId: string): Promise<ApiKhazanaItem[]> {
  if (!getLiveEnabled()) return [];
  try {
    const raw = await fetchJson<any>(`${ARYAVIDYA_API_BASE}/khazana/${batchId}`, 8000);
    if (!raw || !Array.isArray(raw.khazana) || raw.khazana.length === 0) return [];
    return raw.khazana.map((item: any, i: number) => normalizeKhazanaItem(item, i));
  } catch {
    return [];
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
    const data = await fetchJson<any>(url, 8000);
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
 * AryaVidya API is the SOLE source (XOR gateway, breaks bot protection).
 * PiMaxer is kept only as a last-resort fallback.
 * Returns null if all sources fail.
 */
export async function fetchFullBatchContent(
  batchId: string
): Promise<{ subjects: ApiSubject[]; topics: Record<string, ApiTopic[]>; lectures: Record<string, ApiLecture[]> } | null> {
  if (!getLiveEnabled()) return null;

  // Try AryaVidya API — SOLE source with the XOR gateway.
  const aryavidyaContent = await fetchAryaVidyaBatchContent(batchId);
  if (aryavidyaContent && aryavidyaContent.subjects.length > 0) {
    return aryavidyaContent;
  }

  // Last-resort fallback: PiMaxer API.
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
    // AryaVidya unreachable — try PiMaxer.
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
