import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, type Batch } from "../data/catalog";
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
  const [errorMsg, setErrorMsg] = useState("");
  const [subjectId, setSubjectId] = useState("");

  // Fetch live batch content on mount / when id changes.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setBatch(null);
    setSubjectId("");
    setErrorMsg("");

    getBatchLive(id)
      .then((b) => {
        if (cancelled) return;
        setBatch(b);
        setSubjectId(b.subjects[0]?.id ?? "");
        setState("ready");
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message ?? "Failed to load batch content");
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
            <p style={{ color: "var(--muted)", marginTop: 16 }}>Loading batch content from API…</p>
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
            <p style={{ color: "var(--red)", fontWeight: 700, fontSize: 18 }}>
              Could not load batch content.
            </p>
            <p style={{ color: "var(--muted)", marginTop: 8 }}>{errorMsg}</p>
            <p style={{ color: "var(--muted)", marginTop: 8, fontSize: 13 }}>
              The content API is temporarily unavailable. Please try again in a few moments.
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
  const totalLectures = batch.subjects.reduce(
    (a, s) => a + s.chapters.reduce((b, c) => b + c.lectures.length, 0),
    0
  );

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
          <div style={{ marginTop: 8, color: "#2a230f", fontSize: 13, fontWeight: 600 }}>
            {batch.subjects.length} subjects · {totalLectures} lectures
          </div>
        </div>

        {/* Subject tabs */}
        <div className="subjects">
          {batch.subjects.map((s) => {
            const count = s.chapters.reduce((a, c) => a + c.lectures.length, 0);
            return (
              <button
                key={s.id}
                className={"subject" + (s.id === subject?.id ? " active" : "")}
                onClick={() => setSubjectId(s.id)}
              >
                <span className="sb-ico">{s.icon}</span>
                {s.name}
                <span style={{ marginLeft: 4, fontSize: 11, opacity: 0.7 }}>({count})</span>
              </button>
            );
          })}
        </div>

        {/* Chapters and lectures for the selected subject */}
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
