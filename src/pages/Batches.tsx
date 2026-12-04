import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { nexusBatches, type NexusBatch } from "../data/nexusBatches";
import { StarRating } from "../components/StarRating";
import { SearchIcon } from "../components/Icons";
import { Navbar } from "../components/Navbar";

const PAGE = 24;

function filterBatches(list: NexusBatch[], query: string, exam: string) {
  const q = query.trim().toLowerCase();
  return list.filter((b) => {
    const okExam = exam === "All" || b.exam === exam;
    const okQ =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.exam.toLowerCase().includes(q) ||
      b.language.toLowerCase().includes(q);
    return okExam && okQ;
  });
}

export function Batches() {
  const [params, setParams] = useSearchParams();
  const active = params.get("tab") || "All";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  // Exam tabs derived from the imported catalog.
  const tabs = useMemo(() => {
    const exams = Array.from(new Set(nexusBatches.map((b) => b.exam)));
    return ["All", ...exams];
  }, []);

  const filtered = useMemo(
    () => filterBatches(nexusBatches, query, active),
    [query, active]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE, safePage * PAGE);

  useEffect(() => {
    setPage(1);
  }, [query, active]);

  const setTab = (t: string) => {
    if (t === "All") setParams({});
    else setParams({ tab: t });
  };

  const goTo = (p: number) => setPage(Math.min(Math.max(1, p), totalPages));

  return (
    <>
      <Navbar />
      <main className="wrap page">
        <div className="banner">
          <div style={{ fontSize: 30 }}>🎓</div>
          <div style={{ flex: 1 }}>
            <h3>All Batches</h3>
            <p>
              {nexusBatches.length} batches imported from the source site — pick one to
              start watching lectures, solving DPPs and revising notes. 100% free.
            </p>
          </div>
        </div>

        <div className="page__head">
          <div>
            <h1 className="page__title">All Batches</h1>
            <p className="page__sub">
              {filtered.length.toLocaleString()} result{filtered.length === 1 ? "" : "s"}
              {query && ` for “${query}”`}
            </p>
          </div>
          <label className="search">
            <SearchIcon />
            <input
              placeholder="Search batches, e.g. Arjuna, JEE, Kannada"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="tabs">
          {tabs.map((t) => (
            <button
              key={t}
              className={"tab" + (active === t ? " active" : "")}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {pageItems.length === 0 ? (
          <div className="empty">No batches match “{query}”. Try another search.</div>
        ) : (
          <div className="grid">
            {pageItems.map((b) => (
              <Link to={`/batch/${b.id}`} key={b.id} className="card">
                <div className="card__media" style={{ background: undefined }}>
                  {b.image && (
                    <img
                      src={b.image}
                      alt={b.title}
                      className="card__img"
                      loading="lazy"
                      onError={(e) => (e.currentTarget.style.display = "none")}
                    />
                  )}
                  <span className="card__tag">{b.exam}</span>
                  <span className="card__free">{b.discount}</span>
                </div>
                <div className="card__body">
                  <h3 className="card__title">{b.title}</h3>
                  <div className="card__meta">
                    <StarRating value={4.9} /> · {b.language}
                  </div>
                  <p className="card__sub">
                    {b.status} · Started {b.startedOn}
                  </p>
                  <div className="card__foot">
                    <span className="price">
                      <s>{b.mrp}</s> {b.price}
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

        {totalPages > 1 && (
          <div className="pager">
            <button className="btn btn-ghost" onClick={() => goTo(1)} disabled={safePage === 1}>
              « First
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => goTo(safePage - 1)}
              disabled={safePage === 1}
            >
              ‹ Prev
            </button>
            <span className="pager__info">
              Page <strong>{safePage}</strong> of {totalPages.toLocaleString()}
            </span>
            <button
              className="btn btn-ghost"
              onClick={() => goTo(safePage + 1)}
              disabled={safePage === totalPages}
            >
              Next ›
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => goTo(totalPages)}
              disabled={safePage === totalPages}
            >
              Last »
            </button>
          </div>
        )}
      </main>
    </>
  );
}
