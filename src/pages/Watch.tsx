import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatch, type Lecture } from "../data/batches";
import { PlayIcon } from "../components/Icons";
import { Navbar } from "../components/Navbar";
import { NotFound } from "./NotFound";

interface FlatLecture {
  lec: Lecture;
  subject: string;
  chapter: string;
}

export function Watch() {
  const { batchId = "", lectureId = "" } = useParams();
  const batch = getBatch(batchId);

  const flat = useMemo<FlatLecture[]>(() => {
    if (!batch) return [];
    const out: FlatLecture[] = [];
    for (const s of batch.subjects) {
      for (const c of s.chapters) {
        for (const lec of c.lectures) {
          out.push({ lec, subject: s.name, chapter: c.name });
        }
      }
    }
    return out;
  }, [batch]);

  const currentIndex = Math.max(
    0,
    flat.findIndex((f) => f.lec.id === lectureId)
  );
  const [active, setActive] = useState(currentIndex);

  if (!batch) return <NotFound />;

  const current = flat[active] ?? flat[0];

  return (
    <>
      <Navbar />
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
    </>
  );
}
