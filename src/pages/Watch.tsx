import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, getSubjectByIds, type Batch, type Lecture } from "../data/catalog";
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
      // For topic-sourced lectures, we use the sample subject generator
      // (the live API returns different id formats).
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

  const current = flat[active] ?? flat[0];

  return (
    <DashboardLayout>
      <main className="wrap page">
        <Link to={`/batch/${batch.id}`} style={{ color: "var(--muted)", fontWeight: 600, fontSize: 14 }}>
          ← {batch.title}
        </Link>

        <div className="watch" style={{ marginTop: 16 }}>
          <div>
            <div className="player">
              <span className="player__big">
                <PlayIcon size={30} />
              </span>
              <div className="player__note">
                Now playing: <strong>{current.lec.title}</strong> — {current.subject} · {current.chapter}
                <br />
                <span style={{ color: "var(--muted)" }}>
                  Sample video player. Connect your own video source / LMS here.
                </span>
              </div>
            </div>
            <h1 style={{ fontSize: 24, margin: "18px 0 4px" }}>{current.lec.title}</h1>
            <p style={{ color: "var(--muted)", margin: 0 }}>
              {current.subject} · {current.chapter} · {current.lec.duration}
            </p>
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
              </button>
            ))}
          </aside>
        </div>
      </main>
    </DashboardLayout>
  );
}


