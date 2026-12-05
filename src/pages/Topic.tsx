import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { getBatch, getSubjectLive, type Subject } from "../data/catalog";
import { isApiOnline } from "../lib/contentApi";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";
import { useAuth } from "../lib/auth";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
};

type LoadState = "loading" | "ready";
type ViewMode = "app" | "vidcloud";

/** Build the vidcloud SPA hash URL for a subject's lessons page. */
function buildVidcloudLessonsUrl(batchId: string, subjectId: string, name: string): string {
  const subjectName = encodeURIComponent(name || "Subject");
  return `https://vidcloud.eu.org/#lessons/batch/${batchId}/subject/${subjectId}/subjectname/${subjectName}`;
}

export function Topic() {
  const { user, ready } = useAuth();
  const [params] = useSearchParams();
  const batchId = params.get("batchId") ?? "";
  const subjectId = params.get("subjectId") ?? "";
  const name = params.get("name") ?? "Subject";

  const [subject, setSubject] = useState<Subject | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("app");

  const batch = getBatch(batchId);

  useEffect(() => {
    if (!batchId || !subjectId) {
      setState("ready");
      return;
    }
    let cancelled = false;
    setState("loading");
    isApiOnline().then(setApiOnline);
    getSubjectLive(batchId, subjectId, name)
      .then((s) => {
        if (cancelled) return;
        setSubject(s);
        setState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setState("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, subjectId, name]);

  if (!ready) return null;
  if (!user) return <Navigate to="/" replace />;
  if (!batchId) return <Navigate to="/batches" replace />;

  const totalLectures = subject?.chapters.reduce((a, c) => a + c.lectures.length, 0) ?? 0;

  // Show vidcloud iframe when API is offline or user chooses vidcloud view.
  const hasRealContent = apiOnline === true;
  const showVidcloudIframe = viewMode === "vidcloud" || (!hasRealContent && state === "ready");

  return (
    <DashboardLayout>
      <main className="wrap page">
        <Link to={`/batch/${batchId}`} style={{ color: "var(--muted)", fontWeight: 600, fontSize: 14 }}>
          ← Back to batch
        </Link>

        <div className="detail__hero" style={{ background: batch?.gradient ?? "linear-gradient(135deg,#ffd02f,#f5b800)" }}>
          <span
            style={{
              background: "rgba(0,0,0,0.4)",
              color: "#fff",
              padding: "6px 12px",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
            }}
          >
            {batch?.exam ?? "Subject"}
          </span>
          <h1 style={{ color: "#14110a" }}>{name}</h1>
          <p style={{ color: "#2a230f" }}>
            {batch?.title ?? batchId} · {subject?.chapters.length ?? 0} chapters · {totalLectures} lectures
          </p>

          {/* View mode toggle */}
          <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
            <button
              onClick={() => setViewMode("app")}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "none",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                background: viewMode === "app" ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.3)",
                color: viewMode === "app" ? "#14110a" : "#fff",
              }}
            >
              📱 App View
            </button>
            <button
              onClick={() => setViewMode("vidcloud")}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "none",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                background: viewMode === "vidcloud" ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.3)",
                color: viewMode === "vidcloud" ? "#14110a" : "#fff",
              }}
            >
              🌐 Vidcloud Original
            </button>
          </div>

          {apiOnline === false && (
            <div
              style={{
                marginTop: 10,
                background: "rgba(0,0,0,0.35)",
                color: "#fff",
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              ⚡ API unavailable — showing vidcloud SPA for real content.
            </div>
          )}
        </div>

        {/* Vidcloud SPA iframe — shows real lessons from vidcloud.eu.org */}
        {showVidcloudIframe && (
          <div style={{ marginTop: 16 }}>
            <iframe
              src={buildVidcloudLessonsUrl(batchId, subjectId, name)}
              title={`${name} — Vidcloud Lessons`}
              style={{
                width: "100%",
                height: "80vh",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius)",
                background: "#fff",
              }}
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              frameBorder="0"
            />
            <p style={{ color: "var(--muted)", fontSize: 12, marginTop: 8, textAlign: "center" }}>
              Embedded directly from vidcloud.eu.org — real content, same UI as the original site.
            </p>
          </div>
        )}

        {/* Our app UI with API content */}
        {!showVidcloudIframe && (
          state === "loading" ? (
            <div style={{ padding: "40px 0", textAlign: "center" }}>
              <div className="spinner" style={{ width: 32, height: 32, border: "3px solid var(--line)", borderTopColor: "var(--brand)", borderRadius: "50%", margin: "0 auto", animation: "spin 0.8s linear infinite" }} />
              <p style={{ color: "var(--muted)", marginTop: 12 }}>Loading subject content…</p>
            </div>
          ) : (
            subject?.chapters.map((ch) => (
              <div className="chapter" key={ch.id}>
                <div className="chapter__head">
                  <span>{ch.name}</span>
                  <span className="cnt">{ch.lectures.length} lectures</span>
                </div>
                {ch.lectures.map((lec) => (
                  <Link to={`/watch/${batchId}/${lec.id}`} className="lecture" key={lec.id}>
                    <span className="lecture__play">
                      <PlayIcon size={18} />
                    </span>
                    <span className="lecture__main">
                      <div className="lecture__title">
                        {lec.done ? "✅ " : ""}
                        {lec.title}
                      </div>
                      <div className="lecture__meta">{lec.duration}</div>
                    </span>
                    <span className={"lecture__type " + lec.type}>{TYPE_LABEL[lec.type]}</span>
                  </Link>
                ))}
              </div>
            ))
          )
        )}
      </main>
    </DashboardLayout>
  );
}
