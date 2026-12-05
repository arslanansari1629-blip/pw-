/**
 * Build the PW lecture player URL for a video lecture.
 *
 * The source site serves its video player at:
 *   https://nexuslearnings.ai.studio/pw/player?bid=...&sid=...&vid=...&tid=...
 *
 * The URL contract (all query parameters observed from a real player link):
 *   bid            = batch ID
 *   sid            = subject ID
 *   vid            = video ID
 *   tid            = topic / chapter ID
 *   subject_slug   = subject slug (e.g. "mathematics-414671")
 *   topic_slug     = topic slug (e.g. "quadratic-equations-959994")
 *   title          = lecture title (URL-encoded)
 *   batchId        = batch ID (duplicate of bid)
 *   subjectId      = subject ID (duplicate of sid)
 *   childId        = video ID (duplicate of vid)
 *   videoId        = video ID (duplicate of vid)
 *   scheduleId     = video ID (duplicate of vid)
 *   topicId        = topic ID (duplicate of tid)
 *   urlType        = "penpencilvdo"
 *   type           = "live"
 *   isLive         = "true"
 *   batch_name     = batch name (URL-encoded)
 *   teacher        = teacher ID
 *   subject        = subject name
 *   faculty_image  = teacher image URL
 *   image          = lecture thumbnail URL
 *
 * The player page is a client-side-rendered SPA that loads the video stream
 * from the PiMaxer API. Embedding it in an iframe gives a fully working
 * video player with controls, DRM, and live-stream support.
 */

import type { Lecture } from "../data/catalog";

const PLAYER_BASE = "https://nexuslearnings.ai.studio/pw/player";

export interface PlayerUrlParams {
  batchId: string;
  lecture: Lecture;
  batchTitle?: string;
  subjectName?: string;
}

/** Build the full player URL for a video lecture. */
export function buildPlayerUrl({
  batchId,
  lecture,
  batchTitle,
  subjectName,
}: PlayerUrlParams): string {
  const vid = lecture.videoId ?? lecture.id;
  const sid = lecture.subjectId ?? "";
  const tid = lecture.topicId ?? "";
  const params = new URLSearchParams({
    bid: batchId,
    sid,
    vid,
    tid,
    subject_slug: lecture.subject_slug ?? slugify(subjectName ?? lecture.subject ?? ""),
    topic_slug: lecture.topic_slug ?? "",
    title: lecture.title,
    batchId,
    subjectId: sid,
    childId: vid,
    videoId: vid,
    scheduleId: vid,
    topicId: tid,
    urlType: lecture.urlType ?? "penpencilvdo",
    type: lecture.lecture_type ?? "live",
    isLive: lecture.isLive !== undefined ? String(lecture.isLive) : "true",
    batch_name: batchTitle ?? lecture.batch_name ?? "",
    teacher: lecture.teacher ?? "",
    subject: subjectName ?? lecture.subject ?? "",
    faculty_image: lecture.faculty_image ?? "",
    image: lecture.image ?? "",
  });
  return `${PLAYER_BASE}?${params.toString()}`;
}

/** Simple slugify for fallback when the API doesn't provide a slug. */
function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
