/**
 * Build video player URLs for lecture playback.
 *
 * AryaVidya (stream.aryavidya.cc) is the SOLE content source. Vidcloud has
 * been fully removed.
 *
 * The AryaVidya video resolve endpoint returns a signed m3u8 URL hosted on
 * testwave.cc / pw.live / aryavidya.cc. The browser plays it via hls.js
 * through the /api/aryavidya/stream proxy (bypassing CORS).
 *
 * nexuslearnings.ai.studio/pw/player — kept as a fallback player format
 * when AryaVidya resolve fails (embedded as an iframe).
 *
 *    URL contract:
 *      bid, sid, vid, tid, subject_slug, topic_slug, title, batchId,
 *      subjectId, childId, videoId, scheduleId, topicId, urlType, type,
 *      isLive, batch_name, teacher, subject, faculty_image, image
 */

import type { Lecture } from "../data/catalog";

const NEXUS_BASE = "https://nexuslearnings.ai.studio/pw/player";
const ARYAVIDYA_STREAM_BASE = "/api/aryavidya/stream";
const ARYAVIDYA_RESOLVE_BASE = "/api/aryavidya/resolve";

export interface PlayerUrlParams {
  batchId: string;
  lecture: Lecture;
  batchTitle?: string;
  subjectName?: string;
}

/**
 * Build the nexuslearnings.ai.studio player URL — fallback format.
 * Used when the API doesn't return a direct video_url or AryaVidya resolve fails.
 */
export function buildNexusUrl({
  batchId,
  lecture,
  batchTitle,
  subjectName,
}: PlayerUrlParams): string | null {
  // Only build a nexus URL if we have the minimum required fields.
  if (!lecture.videoId && !lecture.id) return null;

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
  return `${NEXUS_BASE}?${params.toString()}`;
}

/**
 * Build the AryaVidya proxied HLS stream URL.
 * The AryaVidya resolve endpoint returns a signed m3u8 URL hosted on
 * testwave.cc / pw.live / aryavidya.cc. This proxies it through the
 * serverless proxy (/api/aryavidya/stream?u=<signed_url>) so the
 * browser can play it without CORS issues.
 */
export function buildAryaVidyaStreamUrl(streamUrl: string): string {
  return `${ARYAVIDYA_STREAM_BASE}?u=${encodeURIComponent(streamUrl)}`;
}

/**
 * Build the AryaVidya resolve URL. The serverless proxy will solve the
 * challenge, PoW, and decrypt the payload to return a signed m3u8 stream URL.
 */
export function buildAryaVidyaResolveUrl(videoId: string, batchId: string): string {
  return `${ARYAVIDYA_RESOLVE_BASE}?video_id=${encodeURIComponent(videoId)}&batch_id=${encodeURIComponent(batchId)}`;
}

/** Simple slugify for fallback when the API doesn't provide a slug. */
function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
