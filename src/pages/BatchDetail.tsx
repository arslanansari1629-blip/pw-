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

export function BatchDetail() {
  const { id = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [subjectId, setSubjectId] = useState("");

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
              ⚡ Content source temporarily unavailable — showing sample content. Live content will load automatically when the API recovers.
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
