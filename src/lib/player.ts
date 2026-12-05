/**
 * Build video player URLs for lecture playback.
 *
 * Two player formats are supported:
 *
 * 1. vidcloud.eu.org/play.php — the primary format. Includes the DIRECT
 *    video stream URL (video_url, a CloudFront MPEG-DASH .mpd manifest).
 *    This enables native DASH playback through the /api/video/* proxy
 *    (avoids CloudFront CORS on the browser).
 *
 *    URL contract (all query parameters):
 *      batch_id, program_id, subject_id, topic_id, video_id, typeId,
 *      video_url, video_name, video_img, video_type, play_type
 *
 * 2. nexuslearnings.ai.studio/pw/player — fallback format (when the API
 *    returns only the nexuslearnings fields, no direct video_url).
 *    Embedded as an iframe.
 *
 *    URL contract:
 *      bid, sid, vid, tid, subject_slug, topic_slug, title, batchId,
 *      subjectId, childId, videoId, scheduleId, topicId, urlType, type,
 *      isLive, batch_name, teacher, subject, faculty_image, image
 */

import type { Lecture } from "../data/catalog";

const VIDCLOUD_BASE = "https://vidcloud.eu.org/play.php";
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
 * Build the vidcloud.eu.org player URL — the primary player format.
 * Uses the direct video_url (CloudFront DASH .mpd) when available.
 */
export function buildVidcloudUrl({
  batchId,
  lecture,
}: PlayerUrlParams): string | null {
  // Require the direct video stream URL to use the vidcloud player.
  if (!lecture.video_url) return null;

  const params = new URLSearchParams({
    batch_id: lecture.batch_id ?? batchId,
    program_id: lecture.program_id ?? "",
    subject_id: lecture.subjectId ?? "",
    topic_id: lecture.topicId ?? "",
    video_id: lecture.videoId ?? lecture.id,
    typeId: lecture.typeId ?? "",
    video_url: lecture.video_url,
    video_name: lecture.video_name ?? lecture.title,
    video_img: lecture.video_img ?? lecture.image ?? "",
    video_type: lecture.video_type ?? "new",
    play_type: lecture.play_type ?? "Lecture",
  });
  return `${VIDCLOUD_BASE}?${params.toString()}`;
}

/**
 * Build the nexuslearnings.ai.studio player URL — fallback format.
 * Used when the API doesn't return a direct video_url.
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
 * Build the proxied video stream URL for native DASH playback.
 * The browser fetches /api/video/* which the Cloudflare Worker forwards
 * to the CloudFront .mpd URL server-side, bypassing CloudFront CORS.
 *
 * The proxy preserves the path suffix (e.g. master.mpd → /api/video/master.mpd)
 * and forwards all query params so DASH segment requests work correctly.
 */
export function buildProxiedVideoUrl(videoUrl: string): string {
  try {
    const u = new URL(videoUrl);
    // Replace the origin with our same-origin proxy path, keeping path + query.
    return `/api/video${u.pathname}${u.search}`;
  } catch {
    return videoUrl;
  }
}

/**
 * Build the AryaVidya proxied HLS stream URL.
 * The AryaVidya resolve endpoint returns a signed m3u8 URL hosted on
 * testwave.cc / pw.live / aryavidya.cc. This proxies it through the
 * Cloudflare Worker (/api/aryavidya/stream?u=<signed_url>) so the
 * browser can play it without CORS issues.
 */
export function buildAryaVidyaStreamUrl(streamUrl: string): string {
  return `${ARYAVIDYA_STREAM_BASE}?u=${encodeURIComponent(streamUrl)}`;
}

/**
 * Build the AryaVidya resolve URL. The Worker will solve the challenge,
 * PoW, and decrypt the payload to return a signed m3u8 stream URL.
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
