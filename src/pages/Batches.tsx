import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { batches, type Batch } from "../data/batches";
import { StarRating } from "../components/StarRating";
import { SearchIcon } from "../components/Icons";
import { Navbar } from "../components/Navbar";

const TABS = ["All", "JEE", "NEET", "Foundation", "Board"] as const;

export function Batches() {
  const [params, setParams] = useSearchParams();
  const active = params.get("tab") || "All";
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    return batches.filter((b: Batch) => {
      const matchTab = active === "All" || b.exam === active;
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.subtitle.toLowerCase().includes(q) ||
        b.tag.toLowerCase().includes(q);
      return matchTab && matchQuery;
    });
  }, [active, query]);

  const setTab = (t: string) => {
    if (t === "All") setParams({});
    else setParams({ tab: t });
  };

  return (
    <>
      <Navbar />
      <main className="wrap page">
        <div className="banner">
          <div style={{ fontSize: 30 }}>🎓</div>
          <div style={{ flex: 1 }}>
            <h3>Welcome back, learner!</h3>
            <p>Pick a batch below to start watching lectures, solving DPPs and revising notes — 100% free.</p>
          </div>
        </div>

        <div className="page__head">
          <div>
            <h1 className="page__title">All Batches</h1>
            <p className="page__sub">{filtered.length} live batches · updated daily</p>
          </div>
          <label className="search">
            <SearchIcon />
            <input
              placeholder="Search batches, e.g. Lakshya JEE"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t}
              className={"tab" + (active === t ? " active" : "")}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="empty">No batches match “{query}”. Try another search.</div>
        ) : (
          <div className="grid">
            {filtered.map((b) => (
              <Link to={`/batch/${b.id}`} key={b.id} className="card">
                <div className="card__media" style={{ background: b.gradient }}>
                  <span className="card__tag">{b.tag}</span>
                  <span className="card__free">FREE</span>
                </div>
                <div className="card__body">
                  <h3 className="card__title">{b.title}</h3>
                  <div className="card__meta">
                    <StarRating value={b.rating} count={b.students} />
                  </div>
                  <p style={{ color: "var(--muted)", fontSize: 13.5, margin: 0 }}>{b.subtitle}</p>
                  <div className="card__foot">
                    <span className="card__meta">
                      {b.subjects.length} subjects <span className="dot" /> {b.exam}
                    </span>
                    <span className="btn btn-primary" style={{ padding: "8px 16px", fontSize: 13 }}>
                      Open
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
