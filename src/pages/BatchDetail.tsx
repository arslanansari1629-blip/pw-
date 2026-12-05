import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, type Batch } from "../data/catalog";
import { isApiOnline } from "../lib/contentApi";
import { StarRating } from "../components/StarRating";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
};

type LoadState = "loading" | "ready" | "error";
type ViewMode = "app" | "vidcloud";

/** Build the vidcloud SPA hash URL for a batch's BatchDetails page. */
function buildVidcloudBatchUrl(batchId: string): string {
  return `https://vidcloud.eu.org/#BatchDetails/batch/${batchId}`;
}

export function BatchDetail() {
  const { id = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("app");

  // Fetch live batch content on mount / when id changes.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setBatch(null);
    setSubjectId("");

    isApiOnline().then(setApiOnline);

    getBatchLive(id)
      .then((b) => {
        if (cancelled) return;
        setBatch(b);
        setSubjectId(b.subjects[0]?.id ?? "");
        setState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const subject = useMemo(
    () => batch?.subjects.find((s) => s.id === subjectId) ?? batch?.subjects[0],
    [batch, subjectId]
  );

  // Determine if the API returned real content (not sample).
  // If the API is offline or the batch has sample subjects, the vidcloud
  // iframe is the primary way to show real content.
  const hasRealContent = apiOnline === true && batch?.subjects.length !== undefined;
  const showVidcloudIframe = viewMode === "vidcloud" || (!hasRealContent && state === "ready");

  if (state === "loading") {
    return (
      <DashboardLayout>
        <main className="wrap page">
          <div style={{ padding: "60px 0", textAlign: "center" }}>
            <div className="spinner" style={spinnerStyle} />
            <p style={{ color: "var(--muted)", marginTop: 16 }}>Loading batch content…</p>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  if (state === "error" || !batch) {
    return (
      <DashboardLayout>
        <main className="wrap page">
          <div style={{ padding: "60px 0", textAlign: "center" }}>
            <p style={{ color: "var(--red)", fontWeight: 700 }}>Could not load batch content.</p>
            <p style={{ color: "var(--muted)", marginTop: 8 }}>
              Please try again later.
            </p>
            <Link to="/batches" className="btn btn-primary" style={{ marginTop: 16 }}>
              Back to batches
            </Link>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  const firstLecture = subject?.chapters[0]?.lectures[0];

  return (
    <DashboardLayout>
      <main className="wrap page">
        <Link to="/batches" style={{ color: "var(--muted)", fontWeight: 600, fontSize: 14 }}>
          ← Back to batches
        </Link>

        <div className="detail__hero" style={{ background: batch.gradient }}>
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
            {batch.tag} · {batch.exam}
          </span>
          <h1 style={{ color: "#14110a" }}>{batch.title}</h1>
          <p style={{ color: "#2a230f" }}>{batch.description}</p>
          <div style={{ marginTop: 12, color: "#2a230f", fontWeight: 700 }}>
            <StarRating value={batch.rating} count={batch.students} /> students enrolled
          </div>

          {/* View mode toggle — switch between our UI and the vidcloud SPA */}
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
              ⚡ API unavailable — showing vidcloud SPA for real content. Switch to "Vidcloud Original" if not auto-loaded.
            </div>
          )}
          {apiOnline === true && (
            <div
              style={{
                marginTop: 10,
                background: "rgba(33,194,103,0.25)",
                color: "#fff",
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              ✅ Live content loaded from API
            </div>
          )}
        </div>

        {/* Vidcloud SPA iframe — shows real content from vidcloud.eu.org */}
        {showVidcloudIframe && (
          <div style={{ marginTop: 16 }}>
            <iframe
              src={buildVidcloudBatchUrl(batch.id)}
              title={`${batch.title} — Vidcloud`}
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

        {/* Our app UI with API content (shown when API is online and not in vidcloud view) */}
        {!showVidcloudIframe && (
          <>
            <div className="subjects">
              {batch.subjects.map((s) => (
                <button
                  key={s.id}
                  className={"subject" + (s.id === subject?.id ? " active" : "")}
                  onClick={() => setSubjectId(s.id)}
                >
                  <span className="sb-ico">{s.icon}</span>
                  {s.name}
                </button>
              ))}
            </div>

            {subject?.chapters.map((ch) => (
              <div className="chapter" key={ch.id}>
                <div className="chapter__head">
                  <span>{ch.name}</span>
                  <span className="cnt">{ch.lectures.length} lectures</span>
                </div>
                {ch.lectures.map((lec) => (
                  <Link
                    to={`/watch/${batch.id}/${lec.id}`}
                    className="lecture"
                    key={lec.id}
                  >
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
            ))}

            {firstLecture && (
              <div style={{ textAlign: "center", marginTop: 26 }}>
                <Link to={`/watch/${batch.id}/${firstLecture.id}`} className="btn btn-primary btn-lg">
                  <PlayIcon size={18} /> Start learning
                </Link>
              </div>
            )}
          </>
        )}
      </main>
    </DashboardLayout>
  );
}

const spinnerStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  border: "3px solid var(--line)",
  borderTopColor: "var(--brand)",
  borderRadius: "50%",
  margin: "0 auto",
  animation: "spin 0.8s linear infinite",
};
