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
        <main className="wrap av-main">
          <div className="av-loader">
            <div className="av-spinner" />
            <p>Loading batch content…</p>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  if (state === "error" || !batch) {
    return (
      <DashboardLayout>
        <main className="wrap av-main">
          <div className="av-error">
            <p className="av-error__title">Could not load batch content.</p>
            <p className="av-error__msg">{errorMsg}</p>
            <Link to="/batches" className="av-btn av-btn--primary">
              Back to batches
            </Link>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  const totalLectures = batch.subjects.reduce(
    (a, s) => a + s.chapters.reduce((b, c) => b + c.lectures.length, 0),
    0
  );

  return (
    <DashboardLayout>
      <main className="wrap av-main">
        <Link to="/batches" className="av-back">
          ← All batches
        </Link>

        {/* Hero */}
        <div className="av-hero">
          <div className="av-hero__badge">{batch.tag} · {batch.exam}</div>
          <h1 className="av-hero__title">{batch.title}</h1>
          <p className="av-hero__desc">{batch.description}</p>
          <div className="av-hero__stats">
            <span className="av-hero__stat">
              <strong>{batch.subjects.length}</strong> Subjects
            </span>
            <span className="av-hero__stat">
              <strong>{totalLectures}</strong> Lectures
            </span>
            <span className="av-hero__stat">
              <StarRating value={batch.rating} count={batch.students} />
            </span>
          </div>
        </div>

        {/* Subject tabs */}
        <div className="av-tabs">
          {batch.subjects.map((s) => {
            const count = s.chapters.reduce((a, c) => a + c.lectures.length, 0);
            return (
              <button
                key={s.id}
                className={"av-tab" + (s.id === subject?.id ? " active" : "")}
                onClick={() => setSubjectId(s.id)}
              >
                <span className="av-tab__name">{s.name}</span>
                <span className="av-tab__count">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Subject content */}
        {subject && (
          <div className="av-content">
            <div className="av-content__head">
              <h2 className="av-content__title">{subject.name}</h2>
              <span className="av-content__count">
                {subject.chapters.length} chapters ·{" "}
                {subject.chapters.reduce((a, c) => a + c.lectures.length, 0)} lectures
              </span>
            </div>

            {subject.chapters.map((ch, idx) => (
              <div className="av-chapter" key={ch.id}>
                <div className="av-chapter__head">
                  <span className="av-chapter__num">{idx + 1}</span>
                  <span className="av-chapter__name">{ch.name}</span>
                  <span className="av-chapter__cnt">{ch.lectures.length} lectures</span>
                </div>
                <div className="av-chapter__body">
                  {ch.lectures.map((lec, leidx) => (
                    <Link
                      to={`/watch/${batch.id}/${lec.id}`}
                      className="av-lecture"
                      key={lec.id}
                    >
                      <span className="av-lecture__play">
                        <PlayIcon size={16} />
                      </span>
                      <span className="av-lecture__main">
                        <span className="av-lecture__title">
                          {lec.done ? "✅ " : ""}
                          {lec.title}
                        </span>
                        <span className="av-lecture__meta">
                          {lec.duration || `Lecture ${leidx + 1}`}
                        </span>
                      </span>
                      <span className={"av-lecture__type av-lecture__type--" + lec.type}>
                        {TYPE_LABEL[lec.type] ?? "Video"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}

            {subject.chapters.length === 0 && (
              <div className="av-empty">No chapters available for this subject.</div>
            )}
          </div>
        )}
      </main>
    </DashboardLayout>
  );
}
