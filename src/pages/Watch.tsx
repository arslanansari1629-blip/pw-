import { useEffect, useMemo, useState, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, type Batch, type Lecture } from "../data/catalog";
import { buildNexusUrl, buildAryaVidyaStreamUrl } from "../lib/player";
import { resolveAryaVidyaVideo } from "../lib/contentApi";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";
import { NotFound } from "./NotFound";

interface FlatLecture {
  lec: Lecture;
  subject: string;
  chapter: string;
}

type LoadState = "loading" | "ready" | "error";

// Player modes
type PlayerMode =
  | { kind: "iframe"; url: string; label: string }
  | { kind: "hls"; streamUrl: string; label: string }
  | { kind: "none" };

export function Watch() {
  const { batchId = "", lectureId = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [playerMode, setPlayerMode] = useState<PlayerMode>({ kind: "none" });
  const [resolving, setResolving] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);

  // Fetch live batch content on mount / when batchId changes.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setBatch(null);
    getBatchLive(batchId)
      .then((b) => {
        if (cancelled) return;
        setBatch(b);
        setState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  const flat = useMemo<FlatLecture[]>(() => {
    if (!batch || state !== "ready") return [];

    const out: FlatLecture[] = [];
    for (const s of batch.subjects) {
      for (const c of s.chapters) {
        for (const lec of c.lectures) {
          out.push({ lec, subject: s.name, chapter: c.name });
        }
      }
    }
    return out;
  }, [batch, batchId, lectureId, state]);

  const currentIndex = Math.max(
    0,
    flat.findIndex((f) => f.lec.id === lectureId)
  );
  const [active, setActive] = useState(currentIndex);

  useEffect(() => {
    setActive(currentIndex);
  }, [currentIndex]);

  const current = flat[active] ?? flat[0];

  // Clean up HLS player on unmount or lecture change.
  useEffect(() => {
    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, []);

  // Resolve and play the video for the current lecture.
  useEffect(() => {
    if (!current || !batchId) return;
    if (current.lec.type !== "video") {
      setPlayerMode({ kind: "none" });
      return;
    }

    // Prefer the samfygros public player (s3-cdn.samfygros.com/play.php) —
    // it handles the DRM/challenge chain for PW lectures.
    if (current.lec.sammy_play) {
      setPlayerMode({ kind: "iframe", url: current.lec.sammy_play, label: "samfygros player" });
      return;
    }

    // If we already have a direct video_url, use it as a native stream.
    if (current.lec.video_url) {
      const proxiedUrl = buildAryaVidyaStreamUrl(current.lec.video_url);
      setPlayerMode({ kind: "hls", streamUrl: proxiedUrl, label: "AryaVidya player" });
      return;
    }

    // Try AryaVidya resolution if we have a video ID (findKey or id).
    const videoId = current.lec.findKey ?? current.lec.videoId ?? current.lec.id;
    if (videoId) {
      setResolving(true);
      setPlayerMode({ kind: "none" });
      resolveAryaVidyaVideo(videoId, batchId)
        .then((resolved) => {
          if (resolved?.stream_url) {
            const proxiedStreamUrl = buildAryaVidyaStreamUrl(resolved.stream_url);
            setPlayerMode({
              kind: "hls",
              streamUrl: proxiedStreamUrl,
              label: "AryaVidya player",
            });
          } else {
            // AryaVidya resolve failed — try nexus fallback.
            const nexusUrl = buildNexusUrl({
              batchId,
              lecture: current.lec,
              batchTitle: batch?.title,
              subjectName: current.subject,
            });
            if (nexusUrl) {
              setPlayerMode({ kind: "iframe", url: nexusUrl, label: "nexuslearnings player" });
            } else {
              setPlayerMode({ kind: "none" });
            }
          }
        })
        .catch(() => {
          const nexusUrl = buildNexusUrl({
            batchId,
            lecture: current.lec,
            batchTitle: batch?.title,
            subjectName: current.subject,
          });
          if (nexusUrl) {
            setPlayerMode({ kind: "iframe", url: nexusUrl, label: "nexuslearnings player" });
          } else {
            setPlayerMode({ kind: "none" });
          }
        })
        .finally(() => setResolving(false));
    } else {
      // No video ID — try nexus fallback.
      const nexusUrl = buildNexusUrl({
        batchId,
        lecture: current.lec,
        batchTitle: batch?.title,
        subjectName: current.subject,
      });
      if (nexusUrl) {
        setPlayerMode({ kind: "iframe", url: nexusUrl, label: "nexuslearnings player" });
      } else {
        setPlayerMode({ kind: "none" });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, batchId]);

  // Attach HLS player when mode is HLS.
  useEffect(() => {
    if (playerMode.kind !== "hls" || !videoRef.current) return;
    const video = videoRef.current;

    // Clean up previous HLS instance.
    hlsRef.current?.destroy();
    hlsRef.current = null;

    // Safari supports HLS natively.
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = playerMode.streamUrl;
      return;
    }

    // Use hls.js for other browsers.
    import("hls.js").then((HlsModule) => {
      const Hls = HlsModule.default;
      if (Hls.isSupported() && videoRef.current) {
        const hls = new Hls({ enableWorker: true });
        hls.loadSource(playerMode.streamUrl);
        hls.attachMedia(videoRef.current);
        hlsRef.current = hls;
      }
    }).catch(() => {
      // hls.js failed to load — try native.
      video.src = playerMode.streamUrl;
    });
  }, [playerMode]);

  if (state === "loading") {
    return (
      <DashboardLayout>
        <main className="wrap page">
          <div style={{ padding: "60px 0", textAlign: "center" }}>
            <div className="spinner" style={{ width: 36, height: 36, border: "3px solid var(--line)", borderTopColor: "var(--brand)", borderRadius: "50%", margin: "0 auto", animation: "spin 0.8s linear infinite" }} />
            <p style={{ color: "var(--muted)", marginTop: 16 }}>Loading lectures…</p>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  if (state === "error" || !batch) {
    return <NotFound />;
  }

  const isVideo = current?.lec.type === "video" && playerMode.kind !== "none";
  const isResolving = resolving;

  return (
    <DashboardLayout>
      <main className="wrap page">
        <Link to={`/batch/${batch.id}`} style={{ color: "var(--muted)", fontWeight: 600, fontSize: 14 }}>
          ← {batch.title}
        </Link>

        <div className="watch" style={{ marginTop: 16 }}>
          <div>
            <div className="player">
              {isResolving ? (
                <div className="player__placeholder">
                  <div className="spinner" style={{ width: 36, height: 36, border: "3px solid var(--line)", borderTopColor: "var(--brand)", borderRadius: "50%", margin: "0 auto", animation: "spin 0.8s linear infinite" }} />
                  <div className="player__note">Resolving video stream…</div>
                </div>
              ) : isVideo && playerMode.kind === "iframe" ? (
                <iframe
                  className="player__iframe"
                  src={playerMode.url}
                  title={current.lec.title}
                  allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  frameBorder="0"
                />
              ) : isVideo && playerMode.kind === "hls" ? (
                <video
                  ref={videoRef}
                  className="player__video"
                  controls
                  autoPlay
                  playsInline
                  poster={current.lec.video_img ?? current.lec.image ?? undefined}
                />
              ) : (
                <div className="player__placeholder">
                  <span className="player__big">
                    <PlayIcon size={30} />
                  </span>
                  <div className="player__note">
                    {current?.lec.type === "notes"
                      ? "📄 Notes — PDF lecture."
                      : current?.lec.type === "dpp"
                      ? "📝 DPP — Practice problems."
                      : "🎬 Video player — no direct stream available for this lecture."}
                  </div>
                </div>
              )}
            </div>

            <h1 style={{ fontSize: 24, margin: "18px 0 4px" }}>{current.lec.title}</h1>
            <p style={{ color: "var(--muted)", margin: 0 }}>
              {current.subject} · {current.chapter} · {current.lec.duration}
              {isVideo ? ` · ${playerMode.label}` : ""}
            </p>

            {/* Video thumbnail */}
            {(current.lec.video_img ?? current.lec.image) && (
              <img
                src={current.lec.video_img ?? current.lec.image}
                alt=""
                style={{
                  width: "100%",
                  maxHeight: 200,
                  objectFit: "cover",
                  borderRadius: "var(--radius)",
                  marginTop: 12,
                }}
              />
            )}

            {/* Stream info */}
            {playerMode.kind === "hls" && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 12px",
                  background: "var(--card-2)",
                  borderRadius: 8,
                  fontSize: 12,
                  color: "var(--muted)",
                  fontFamily: "monospace",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                📡 Stream: {playerMode.streamUrl}
              </div>
            )}

            {/* Next / previous navigation */}
            <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "space-between" }}>
              <button
                className="btn btn-ghost"
                disabled={active <= 0}
                onClick={() => setActive((i) => Math.max(0, i - 1))}
                style={{ opacity: active <= 0 ? 0.4 : 1 }}
              >
                ← Previous
              </button>
              <button
                className="btn btn-ghost"
                disabled={active >= flat.length - 1}
                onClick={() => setActive((i) => Math.min(flat.length - 1, i + 1))}
                style={{ opacity: active >= flat.length - 1 ? 0.4 : 1 }}
              >
                Next →
              </button>
            </div>
          </div>

          <aside className="playlist">
            <div className="playlist__head">Lectures ({flat.length})</div>
            {flat.map((f, i) => (
              <button
                key={f.lec.id}
                className={"playlist__item" + (i === active ? " active" : "")}
                style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", color: "inherit" }}
                onClick={() => setActive(i)}
              >
                <span className="playlist__num">{i + 1}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{f.lec.title}</span>
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>
                    {f.subject} · {f.lec.duration}
                  </span>
                </span>
                {f.lec.type === "video" && (
                  <PlayIcon size={14} />
                )}
              </button>
            ))}
          </aside>
        </div>
      </main>
    </DashboardLayout>
  );
}
