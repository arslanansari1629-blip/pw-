import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { getBatch, getSubjectLive, type Subject } from "../data/catalog";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";
import { useAuth } from "../lib/auth";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
};

type LoadState = "loading" | "ready" | "error";

export function Topic() {
  const { user, ready } = useAuth();
  const [params] = useSearchParams();
  const batchId = params.get("batchId") ?? "";
  const subjectId = params.get("subjectId") ?? "";
  const name = params.get("name") ?? "Subject";

  const [subject, setSubject] = useState<Subject | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  const batch = getBatch(batchId);

  useEffect(() => {
    if (!batchId || !subjectId) {
      setState("error");
      setErrorMsg("Missing batch or subject parameters.");
      return;
    }
    let cancelled = false;
    setState("loading");
    setSubject(null);
    setErrorMsg("");

    getSubjectLive(batchId, subjectId, name)
      .then((s) => {
        if (cancelled) return;
        setSubject(s);
        setState("ready");
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message ?? "Failed to load subject content");
        setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [batchId, subjectId, name]);

  if (!ready) return null;
  if (!user) return <Navigate to="/" replace />;
  if (!batchId) return <Navigate to="/batches" replace />;

  const totalLectures = subject?.chapters.reduce((a, c) => a + c.lectures.length, 0) ?? 0;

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
        </div>

        {state === "loading" ? (
          <div style={{ padding: "40px 0", textAlign: "center" }}>
            <div className="spinner" style={{ width: 32, height: 32, border: "3px solid var(--line)", borderTopColor: "var(--brand)", borderRadius: "50%", margin: "0 auto", animation: "spin 0.8s linear infinite" }} />
            <p style={{ color: "var(--muted)", marginTop: 12 }}>Loading subject content from API…</p>
          </div>
        ) : state === "error" ? (
          <div style={{ padding: "40px 0", textAlign: "center" }}>
            <p style={{ color: "var(--red)", fontWeight: 700, fontSize: 18 }}>
              Could not load subject content.
            </p>
            <p style={{ color: "var(--muted)", marginTop: 8 }}>{errorMsg}</p>
            <p style={{ color: "var(--muted)", marginTop: 8, fontSize: 13 }}>
              The content API is temporarily unavailable. Please try again in a few moments.
            </p>
            <Link to={`/batch/${batchId}`} className="btn btn-primary" style={{ marginTop: 16 }}>
              Back to batch
            </Link>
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
        )}
      </main>
    </DashboardLayout>
  );
}
