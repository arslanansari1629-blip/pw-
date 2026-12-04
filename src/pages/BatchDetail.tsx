import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatch } from "../data/catalog";
import { StarRating } from "../components/StarRating";
import { PlayIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";
import { NotFound } from "./NotFound";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
};

export function BatchDetail() {
  const { id = "" } = useParams();
  const batch = getBatch(id);
  const [subjectId, setSubjectId] = useState(batch?.subjects[0]?.id ?? "");

  const subject = useMemo(
    () => batch?.subjects.find((s) => s.id === subjectId) ?? batch?.subjects[0],
    [batch, subjectId]
  );

  if (!batch) return <NotFound />;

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
