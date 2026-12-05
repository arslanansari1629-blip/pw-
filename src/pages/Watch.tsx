import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, getSubjectByIds, type Batch, type Lecture } from "../data/catalog";
import { buildVidcloudUrl, buildNexusUrl, buildProxiedVideoUrl } from "../lib/player";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";
import { NotFound } from "./NotFound";

interface FlatLecture {
  lec: Lecture;
  subject: string;
  chapter: string;
}

type LoadState = "loading" | "ready" | "error";

export function Watch() {
  const { batchId = "", lectureId = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");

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

    // Lectures linked from a /study/topic page carry ids of the form
    // t_<batchId>_<subjectId>_<chapter>_<lecture>.
    if (lectureId.startsWith("t_")) {
      const parts = lectureId.split("_");
      const subjectId = parts[2] ?? "";
      const subj = getSubjectByIds(batchId, subjectId, "");
      const out: FlatLecture[] = [];
      for (const c of subj.chapters) {
        for (const lec of c.lectures) {
          out.push({ lec, subject: subj.name, chapter: c.name });
        }
      }
      return out;
    }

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

  // Keep the highlighted lecture in sync when navigating between lectures.
  useEffect(() => {
    setActive(currentIndex);
  }, [currentIndex]);

  const current = flat[active] ?? flat[0];

  // Determine the best player URL for the current lecture.
  // Priority: vidcloud (has direct video_url) → nexuslearnings → none.
  const playerConfig = useMemo(() => {
    if (!current || !batchId || current.lec.type !== "video") return null;

    // Primary: vidcloud player (includes direct video stream URL).
    const vidcloudUrl = buildVidcloudUrl({
      batchId,
      lecture: current.lec,
      batchTitle: batch?.title,
      subjectName: current.subject,
    });
    if (vidcloudUrl) {
      return {
        kind: "iframe" as const,
        url: vidcloudUrl,
        label: "vidcloud player",
        hasDirectStream: Boolean(current.lec.video_url),
      };
    }

    // Fallback: nexuslearnings player.
    const nexusUrl = buildNexusUrl({
      batchId,
      lecture: current.lec,
      batchTitle: batch?.title,
      subjectName: current.subject,
    });
    if (nexusUrl) {
      return {
        kind: "iframe" as const,
        url: nexusUrl,
        label: "nexuslearnings player",
        hasDirectStream: false,
      };
    }

    return null;
  }, [current, batchId, batch]);

  // Proxied video URL for native playback (when a direct stream is available).
  const proxiedVideoUrl = useMemo(() => {
    if (!current?.lec.video_url) return null;
    return buildProxiedVideoUrl(current.lec.video_url);
  }, [current]);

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

  const isVideo = current?.lec.type === "video" && playerConfig;

  return (
    <DashboardLayout>
      <main className="wrap page">
        <Link to={`/batch/${batch.id}`} style={{ color: "var(--muted)", fontWeight: 600, fontSize: 14 }}>
          ← {batch.title}
        </Link>

        <div className="watch" style={{ marginTop: 16 }}>
          <div>
            <div className="player">
              {isVideo && playerConfig ? (
                <iframe
                  className="player__iframe"
                  src={playerConfig.url}
                  title={current.lec.title}
                  allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  frameBorder="0"
                />
              ) : (
                <div className="player__placeholder">
                  <span className="player__big">
                    <PlayIcon size={30} />
                  </span>
                  <div className="player__note">
                    {current?.lec.type === "notes"
                      ? "📄 Notes — PDF lecture (download from the batch page)."
                      : current?.lec.type === "dpp"
                      ? "📝 DPP — Practice problems (download from the batch page)."
                      : "Sample video player. Live video will load here when the API is available."}
                  </div>
                </div>
              )}
            </div>

            <h1 style={{ fontSize: 24, margin: "18px 0 4px" }}>{current.lec.title}</h1>
            <p style={{ color: "var(--muted)", margin: 0 }}>
              {current.subject} · {current.chapter} · {current.lec.duration}
              {isVideo && playerConfig ? ` · ${playerConfig.label}` : " · Live video requires API access"}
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

            {/* Stream info (for debugging / transparency) */}
            {proxiedVideoUrl && (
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
                📡 Stream: {proxiedVideoUrl}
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
