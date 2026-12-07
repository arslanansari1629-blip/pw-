import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, type Batch } from "../data/catalog";
import { fetchAryaVidyaKhazana, type ApiKhazanaItem } from "../lib/contentApi";
import { StarRating } from "../components/StarRating";
import { PlayIcon, FileIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
};

type LoadState = "loading" | "ready" | "error";
type Tab = "subjects" | "khazana";

export function BatchDetail() {
  const { id = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [tab, setTab] = useState<Tab>("subjects");
  const [khazana, setKhazana] = useState<ApiKhazanaItem[]>([]);
  const [khazanaLoading, setKhazanaLoading] = useState(false);

  // Fetch batch content on mount / when id changes.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setBatch(null);
    setSubjectId("");
    setErrorMsg("");
    setKhazana([]);
    setTab("subjects");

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

  // Fetch khazana when tab is opened or batch changes.
  useEffect(() => {
    if (tab !== "khazana" || !id || !batch) return;
    if (khazana.length > 0) return;
    let cancelled = false;
    setKhazanaLoading(true);
    fetchAryaVidyaKhazana(id)
      .then((items) => {
        if (!cancelled) setKhazana(items);
      })
      .catch(() => {
        if (!cancelled) setKhazana([]);
      })
      .finally(() => {
        if (!cancelled) setKhazanaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, id, batch, khazana.length]);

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

        {/* Tab bar */}
        <div className="av-tabbar">
          <button
            className={"av-tabbar__btn" + (tab === "subjects" ? " active" : "")}
            onClick={() => setTab("subjects")}
          >
            Subjects
          </button>
          <button
            className={"av-tabbar__btn" + (tab === "khazana" ? " active" : "")}
            onClick={() => setTab("khazana")}
          >
            Khazana
          </button>
        </div>

        {/* Subjects tab */}
        {tab === "subjects" && (
          <>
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
          </>
        )}

        {/* Khazana tab */}
        {tab === "khazana" && (
          <div className="av-content">
            <div className="av-content__head">
              <h2 className="av-content__title">Khazana · Study Materials</h2>
              <span className="av-content__count">
                {khazana.length} materials
              </span>
            </div>

            {khazanaLoading && (
              <div className="av-loader av-loader--inline">
                <div className="av-spinner" />
                <p>Loading study materials…</p>
              </div>
            )}

            {!khazanaLoading && khazana.length === 0 && (
              <div className="av-khazana-empty">
                <FileIcon size={48} />
                <p className="av-khazana-empty__title">No study materials available</p>
                <p className="av-khazana-empty__msg">
                  Khazana materials haven't been published for this batch yet. Check back later.
                </p>
              </div>
            )}

            {!khazanaLoading && khazana.length > 0 && (
              <div className="av-khazana-grid">
                {khazana.map((item) => (
                  <div className="av-khazana-card" key={item.id}>
                    <div className="av-khazana-card__icon">
                      <FileIcon size={24} />
                    </div>
                    <div className="av-khazana-card__body">
                      <span className="av-khazana-card__title">{item.title}</span>
                      {(item.subject || item.chapter) && (
                        <span className="av-khazana-card__subject">
                          {item.subject && <>{item.subject}</>}
                          {item.chapter && (item.subject ? " · " : "")}{item.chapter}
                        </span>
                      )}
                      {item.type && (
                        <span className="av-khazana-card__type">{item.type}</span>
                      )}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="av-khazana-card__link"
                        >
                          Open material ↗
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </DashboardLayout>
  );
}
