import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  makeCatalog,
  searchCatalog,
  TOTAL,
  type BatchCard,
} from "../data/catalog";
import { StarRating } from "../components/StarRating";
import { SearchIcon } from "../components/Icons";
import { Navbar } from "../components/Navbar";

const TABS = ["All", "JEE", "NEET", "Foundation", "Board", "SSC", "CUET"] as const;
const PAGE = 24;

export function Batches() {
  const [params, setParams] = useSearchParams();
  const active = params.get("tab") || "All";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  // 19k-entry catalog generated once.
  const catalog = useMemo<BatchCard[]>(() => makeCatalog(TOTAL), []);

  const filtered = useMemo(
    () => searchCatalog(catalog, query, active),
    [catalog, query, active]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE, safePage * PAGE);

  // Reset to first page whenever the filter changes.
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
            <h3>Welcome back, learner!</h3>
            <p>
              {TOTAL.toLocaleString()} batches available — pick one to start watching
              lectures, solving DPPs and revising notes. 100% free.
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

        {pageItems.length === 0 ? (
          <div className="empty">No batches match “{query}”. Try another search.</div>
        ) : (
          <div className="grid">
            {pageItems.map((b) => (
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
                    <span className="card__meta">{b.exam}</span>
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
            <span className="pager__jump">
              Go
              <input
                type="number"
                min={1}
                max={totalPages}
                defaultValue={safePage}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const v = Number((e.target as HTMLInputElement).value);
                    if (v) goTo(v);
                  }
                }}
              />
            </span>
          </div>
        )}
      </main>
    </>
  );
}
